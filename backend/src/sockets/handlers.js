import * as registry from "./registry.js";
import * as availabilityService from "../services/availability.service.js";
import * as callsService from "../services/calls.service.js";
import * as chatService from "../services/chat.service.js";
import * as billingService from "../services/billing.service.js";
import * as giftService from "../services/gift.service.js";
import { allowCallInvite, allowChatSend, allowStreamChat, allowStreamGift, allowDmSend, allowDmTyping } from "./rateLimit.js";
import { randomUUID } from "crypto";

// Live-stream chat body cap. Shorter than 1:1/DM chat (2000) — live chat is
// quick reactions, and a smaller cap keeps the fast-scrolling feed readable.
const STREAM_CHAT_MAX_LEN = 500;

// Emit a typed event to every socket belonging to a user. Returns the count
// of sockets reached, so the caller can detect "user is offline" (returns 0).
const emitToUser = (io, userId, event, payload) => {
  const sockets = registry.getSocketsForUser(userId);
  sockets.forEach((sid) => io.to(sid).emit(event, payload));
  return sockets.length;
};

// Wire up all event handlers for a freshly connected, authenticated socket.
// Auth has already happened in middleware (see ./index.js) — `socket.data.user`
// is guaranteed present here.
export const attachHandlers = (io, socket) => {
  const { id: userId, role } = socket.data.user;

  // 1) REGISTER --------------------------------------------------------------
  // The client connects with auth.token already set, so register immediately
  // on connect rather than waiting for an explicit "register" event. The
  // explicit event is still supported as a no-op-with-ack for clients that
  // want a confirmation roundtrip.
  registry.register(userId, socket.id);

  // Creators automatically become "online" when their socket connects (the
  // REST heartbeat covers reconnect cases too, but this fires faster).
  if (role === "CREATOR") {
    availabilityService.setCreatorOnline(userId).then((res) => {
      broadcastStatus(io, userId, res?.status || "online");
    }).catch((err) => {
      console.error("[socket] setCreatorOnline failed:", err.message);
    });
  }

  socket.on("register", (_payload, ack) => {
    if (typeof ack === "function") ack({ ok: true, userId });
  });

  // 2) CALL INVITE -----------------------------------------------------------
  // Caller has already POST /calls/initiate and now wants the callee to ring.
  // We update the call status to RINGING and forward the invite. If the
  // callee has no live sockets, we mark the call MISSED immediately.
  socket.on("call:invite", async ({ callId, calleeUserId, callerName, callType }, ack) => {
    try {
      const allowed = await allowCallInvite(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false, reason: "rate_limited" });
        return;
      }

      // Prevent calls if the creator is currently live streaming or already in a call
      const presence = await availabilityService.isCreatorOnline(calleeUserId);
      if (presence.status === "streaming" || presence.status === "in_call") {
        // Mark as MISSED immediately so it shows in history but doesn't ring
        await callsService.updateCallStatus({
          callId,
          requesterId: userId,
          status: "MISSED",
        });
        const reason =
          presence.status === "streaming"
            ? "creator_busy_streaming"
            : "creator_busy_in_call";
        if (typeof ack === "function") ack({ ok: false, reason });
        return;
      }

      // Move the call to RINGING. updateCallStatus enforces participant check.
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "RINGING",
      });

      // callType is taken from the DB row (server-authoritative), but we
      // accept the client's hint as a sanity check.
      if (callType && callType !== call.callType) {
        console.warn(`[socket call:invite] callType mismatch client=${callType} db=${call.callType}`);
      }

      const reached = emitToUser(io, calleeUserId, "call:incoming", {
        callId: call.id,
        channelName: call.channelName,
        callerId: userId,
        callerName: callerName || "Someone",
        callType: call.callType,
      });

      if (reached === 0) {
        // Callee not connected. Mark missed so the caller sees the right state.
        await callsService.updateCallStatus({
          callId,
          requesterId: userId,
          status: "MISSED",
        });
        if (typeof ack === "function") ack({ ok: false, reason: "callee_offline" });
        return;
      }

      if (typeof ack === "function") ack({ ok: true, reached });
    } catch (err) {
      console.error("[socket call:invite]", err.message);
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 3) CALL ACCEPTED --------------------------------------------------------
  // Callee tells the server they accepted. We update DB + notify the caller.
  // Both sides will then call POST /calls/token and join the Agora channel.
  socket.on("call:accepted", async ({ callId }, ack) => {
    try {
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "ACCEPTED",
      });
      // Notify the caller (the OTHER participant). Works for both directions.
      const otherUserId = call.callerId === userId ? call.calleeId : call.callerId;
      if (otherUserId) {
        emitToUser(io, otherUserId, "call:accepted", {
          callId: call.id,
          channelName: call.channelName,
        });
      }
      // Mark both sides as in_call for presence badges.
      [call.callerId, call.calleeId].forEach((uid) => {
        if (uid) {
          availabilityService.setCreatorStatus(uid, "in_call").then(() => {
            broadcastStatus(io, uid, "in_call");
          }).catch(() => null);
        }
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 3b) CALL CONNECTED -------------------------------------------------------
  // A participant reports that remote media actually arrived (remoteJoined).
  // This — NOT the accept tap — starts the billing clock, so a call that stays
  // on "Connecting…" and never establishes media is charged 0. Idempotent.
  socket.on("call:connected", async ({ callId }, ack) => {
    try {
      const call = await callsService.markCallConnected({ callId, requesterId: userId });
      // Media is live — start the per-minute billing clock for 1:1 calls. The
      // viewer (call.callerId) pays. startBilling is idempotent, so the second
      // participant's call:connected won't double-bill. Livestreams are free.
      if (call && (call.callType === "PRIVATE_CALL" || call.callType === "AUDIO_CALL")) {
        // Promotional free window + platform fee are resolved once here and
        // frozen for the call, so a settings edit mid-call can't re-price it.
        const terms = await billingService.resolveBillingTerms({
          payerId: call.callerId,
          payeeId: call.calleeId,
        });
        billingService.startBilling({
          callId: call.id,
          payerId: call.callerId, // viewer pays
          payeeId: call.calleeId, // creator earns
          ratePerMinute: call.rateSnapshotPerMinute,
          ...terms,
        });
      }
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 4) CALL REJECTED --------------------------------------------------------
  socket.on("call:rejected", async ({ callId }, ack) => {
    try {
      billingService.stopBilling(callId);
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "REJECTED",
      });
      const otherUserId = call.callerId === userId ? call.calleeId : call.callerId;
      if (otherUserId) {
        emitToUser(io, otherUserId, "call:rejected", { callId: call.id });
      }
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 5) CALL ENDED -----------------------------------------------------------
  // Either side can hang up. Notify the other side so they leave the channel.
  socket.on("call:ended", async ({ callId }, ack) => {
    try {
      billingService.stopBilling(callId);
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "ENDED",
      });
      const otherUserId = call.callerId === userId ? call.calleeId : call.callerId;
      if (otherUserId) {
        emitToUser(io, otherUserId, "call:ended", {
          callId: call.id,
          endedBy: userId,
          durationSec: call.durationSec,
          rateSnapshotPerMinute: call.rateSnapshotPerMinute,
        });
      }
      // Restore both participants to "online" if connected, or clear stale in_call.
      [call.callerId, call.calleeId].forEach((uid) => {
        if (!uid) return;
        if (registry.isUserConnected(uid)) {
          availabilityService.setCreatorStatus(uid, "online").then(() => {
            broadcastStatus(io, uid, "online");
          }).catch(() => null);
        } else {
          availabilityService.setCreatorOffline(uid).catch(() => null);
        }
      });
      if (typeof ack === "function") {
        ack({
          ok: true,
          durationSec: call.durationSec,
          rateSnapshotPerMinute: call.rateSnapshotPerMinute,
        });
      }
    } catch (err) {
      // Even if the call was already ended milliseconds earlier (409), ensure
      // this participant is not left stuck in "in_call".
      if (registry.isUserConnected(userId)) {
        availabilityService.setCreatorStatus(userId, "online").then(() => {
          broadcastStatus(io, userId, "online");
        }).catch(() => null);
      }
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 6) CALL CANCELLED -------------------------------------------------------
  // Caller cancels before callee picks up. Mirror of REJECTED but other side.
  socket.on("call:cancelled", async ({ callId }, ack) => {
    try {
      billingService.stopBilling(callId);
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "CANCELLED",
      });
      const otherUserId = call.callerId === userId ? call.calleeId : call.callerId;
      if (otherUserId) {
        emitToUser(io, otherUserId, "call:cancelled", { callId: call.id });
      }
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 7) STREAM STARTED / ENDED -----------------------------------------------
  socket.on("stream:started", async ({ callId }, ack) => {
    try {
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "LIVE",
      });
      await availabilityService.setCreatorStatus(userId, "streaming").catch(() => null);
      broadcastStatus(io, userId, "streaming");
      io.emit("stream:started", {
        callId: call.id,
        hostUserId: call.callerId,
        channelName: call.channelName,
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  socket.on("stream:ended", async ({ callId }, ack) => {
    try {
      const call = await callsService.updateCallStatus({
        callId,
        requesterId: userId,
        status: "ENDED",
      });
      if (registry.isUserConnected(userId)) {
        await availabilityService.setCreatorStatus(userId, "online").catch(() => null);
        broadcastStatus(io, userId, "online");
      }
      io.emit("stream:ended", { callId: call.id, hostUserId: call.callerId });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 8) STREAM VIEWER COUNT -------------------------------------------------
  // Viewers join a specific socket room for the stream so we can track
  // the exact number of people watching in real time.
  socket.on("stream:join", ({ callId }) => {
    const roomName = `stream:${callId}`;
    socket.join(roomName);

    // The host also joins this room (to receive the count), so subtract 1 —
    // otherwise an empty stream wrongly reads "1 viewer".
    const size = io.sockets.adapter.rooms.get(roomName)?.size || 0;
    const count = Math.max(0, size - 1);
    io.to(roomName).emit("stream:viewer_count", { callId, count });

    if (process.env.NODE_ENV === "development") {
      console.log(`[socket] user=${userId} joined stream=${callId} count=${count}`);
    }
  });

  socket.on("stream:leave", ({ callId }) => {
    const roomName = `stream:${callId}`;
    socket.leave(roomName);

    const size = io.sockets.adapter.rooms.get(roomName)?.size || 0;
    const count = Math.max(0, size - 1);
    io.to(roomName).emit("stream:viewer_count", { callId, count });
  });

  // 8b) STREAM CHAT: SEND --------------------------------------------------
  // Instagram-style live chat. Ephemeral — never persisted; messages live only
  // as long as the stream and only in viewers' buffers. We fan the message out
  // with a GLOBAL io.emit — the SAME pattern the stream:started / stream:ended
  // events above use — instead of a socket room. Rooms proved fragile here: the
  // Agora media lifecycle (useAgoraStream) leaves/rejoins its stream room on
  // every teardown, and reconnects drop room membership, so a viewer could
  // silently fall out of the room and stop receiving messages. A global emit
  // has no membership to lose; every client filters by callId in its slice and
  // only renders the stream it's watching. The sender identity (name/avatar)
  // comes from the authenticated socket, so it can't be spoofed, and the sender
  // gets its own broadcast back to reconcile the optimistic copy via clientId.
  socket.on("stream:chat", async ({ callId, body, clientId }, ack) => {
    try {
      if (!callId) {
        if (typeof ack === "function") ack({ ok: false, reason: "callId_required" });
        return;
      }

      const allowed = await allowStreamChat(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false, reason: "rate_limited" });
        return;
      }

      const trimmed = (body || "").toString().trim();
      if (!trimmed) {
        if (typeof ack === "function") ack({ ok: false, reason: "empty" });
        return;
      }
      const text = trimmed.slice(0, STREAM_CHAT_MAX_LEN);

      const { id: senderId, name: senderName, avatarUrl: senderAvatar } = socket.data.user;
      const message = {
        id: randomUUID(),
        callId,
        senderId,
        senderName,
        senderAvatar: senderAvatar || null,
        body: text,
        createdAt: new Date().toISOString(),
        clientId,
      };

      io.emit("stream:chat", message);
      if (typeof ack === "function") ack({ ok: true, message });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 8c) STREAM GIFT --------------------------------------------------------
  // A viewer sends a paid gift to the creator during a livestream. The service
  // moves the points atomically (viewer → creator) and records the gift; we
  // then broadcast the gift globally (like chat, so it shows in every viewer's
  // feed + animation) and push fresh wallet balances to both parties. On any
  // failure (insufficient balance, not live, unknown gift) NOTHING is charged
  // and the sender gets the reason back via ack.
  socket.on("stream:gift", async ({ callId, giftKey, clientId }, ack) => {
    try {
      if (!callId || !giftKey) {
        if (typeof ack === "function") ack({ ok: false, reason: "callId_and_giftKey_required" });
        return;
      }

      const allowed = await allowStreamGift(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false, reason: "rate_limited" });
        return;
      }

      const { gift, record, creatorId, senderBalance, creatorBalance } =
        await giftService.sendStreamGift({ senderId: userId, callId, giftKey, clientId });

      const { name: senderName, avatarUrl: senderAvatar } = socket.data.user;
      const payload = {
        id: record.id,
        callId,
        giftKey: gift.key,
        label: gift.label,
        emoji: gift.emoji,
        value: gift.value,
        senderId: userId,
        senderName,
        senderAvatar: senderAvatar || null,
        createdAt: record.createdAt,
        clientId,
      };

      // Everyone watching sees the gift.
      io.emit("stream:gift", payload);

      // Live wallet updates: viewer's balance drops, creator's rises.
      emitToUser(io, userId, "wallet:update", { balance: senderBalance });
      emitToUser(io, creatorId, "wallet:update", { balance: creatorBalance });

      if (typeof ack === "function") ack({ ok: true, gift: payload, balance: senderBalance });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 9) CHAT: SEND ------------------------------------------------------------
  // In-call chat. The sender must be a participant on the call and the call
  // must not be in a terminal status. We persist first, then fan out to the
  // recipient's sockets (and ack the sender with the persisted row so the
  // client can replace its optimistic message).
  socket.on("call:chat:send", async (payload = {}, ack) => {
    const { callId, body, clientId } = payload || {};
    try {
      const allowed = await allowChatSend(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false, reason: "rate_limited" });
        return;
      }

      const { message, recipientId } = await chatService.sendMessage({
        callId,
        senderId: userId,
        body,
      });

      if (recipientId) {
        emitToUser(io, recipientId, "call:chat:message", { ...message, clientId });
      }

      if (typeof ack === "function") ack({ ok: true, message, clientId });
    } catch (err) {
      console.error("[socket call:chat:send]", err.message);
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 10) CHAT: TYPING ---------------------------------------------------------
  // Ephemeral — never persisted. Forwarded straight to the other participant
  // so we can show a "… typing" indicator. Silently drops if the sender isn't
  // a participant or the call is terminal.
  socket.on("call:chat:typing", async ({ callId, isTyping }, ack) => {
    try {
      const peerId = await chatService.resolveCallPeer({ callId, requesterId: userId });
      if (!peerId) {
        if (typeof ack === "function") ack({ ok: false, reason: "not_participant" });
        return;
      }
      emitToUser(io, peerId, "call:chat:typing", {
        callId,
        fromUserId: userId,
        isTyping: !!isTyping,
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 11) CHAT: READ -----------------------------------------------------------
  // Receiver acknowledges they've seen the messages. We flip readAt and
  // notify the sender so their UI can show "Seen". Idempotent: a second
  // read for the same messages is a no-op.
  socket.on("call:chat:read", async ({ callId }, ack) => {
    try {
      const { messageIds, senderId, readAt } = await chatService.markMessagesRead({
        callId,
        readerId: userId,
      });
      if (senderId && messageIds.length > 0) {
        emitToUser(io, senderId, "call:chat:read", {
          callId,
          messageIds,
          readAt: readAt?.toISOString?.() || null,
        });
      }
      if (typeof ack === "function") ack({ ok: true, count: messageIds.length });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 12) DM: JOIN -------------------------------------------------------------
  // Client joins the socket room for a conversation so they receive realtime
  // messages. We verify participation before admitting to the room.
  socket.on("dm:join", async ({ conversationId }, ack) => {
    try {
      const peer = await chatService.resolveDmPeer({ conversationId, requesterId: userId });
      if (peer === null) {
        if (typeof ack === "function") ack({ ok: false, reason: "not_participant" });
        return;
      }
      socket.join(`dm:${conversationId}`);
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 13) DM: MESSAGE ----------------------------------------------------------
  // Persist then fan out to the conversation room. The sender gets the
  // server-persisted row back via ack (replaces the optimistic message).
  socket.on("dm:message", async ({ conversationId, body, clientMsgId }, ack) => {
    try {
      const allowed = await allowDmSend(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false, reason: "rate_limited" });
        return;
      }

      const { message, recipientId, conv } = await chatService.sendDm({
        conversationId,
        senderId: userId,
        senderRole: role,
        body,
      });

      const roomName = `dm:${conversationId}`;
      // Broadcast to both participants in the room (sender included so other tabs update).
      io.to(roomName).emit("dm:message:new", { ...message, clientMsgId });

      // Bump the inbox for both participants even if they haven't joined the room yet.
      const bumpPayload = {
        conversationId,
        lastMessageAt: new Date().toISOString(),
        lastMessage: { body: message.body, senderId: userId },
      };
      emitToUser(io, recipientId, "dm:conversation:bump", bumpPayload);
      emitToUser(io, userId, "dm:conversation:bump", bumpPayload);

      if (typeof ack === "function") ack({ ok: true, message, clientMsgId });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 14) DM: TYPING -----------------------------------------------------------
  // Ephemeral — forwarded to the room but not persisted.
  socket.on("dm:typing", async ({ conversationId, isTyping }, ack) => {
    try {
      const allowed = await allowDmTyping(userId);
      if (!allowed) {
        if (typeof ack === "function") ack({ ok: false });
        return;
      }
      const peer = await chatService.resolveDmPeer({ conversationId, requesterId: userId });
      if (!peer) {
        if (typeof ack === "function") ack({ ok: false, reason: "not_participant" });
        return;
      }
      socket.to(`dm:${conversationId}`).emit("dm:typing", {
        conversationId,
        fromUserId: userId,
        isTyping: !!isTyping,
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 15) DM: READ -------------------------------------------------------------
  // Receiver acknowledges messages seen. Notifies the sender so they can show
  // a "Seen" indicator.
  socket.on("dm:read", async ({ conversationId }, ack) => {
    try {
      const { messageIds, senderId, readAt } = await chatService.markDmConversationRead({
        conversationId,
        userId,
      });
      if (senderId && messageIds.length > 0) {
        emitToUser(io, senderId, "dm:read:update", {
          conversationId,
          messageIds,
          readAt: readAt?.toISOString?.() ?? null,
        });
      }
      if (typeof ack === "function") ack({ ok: true, count: messageIds.length });
    } catch (err) {
      if (typeof ack === "function") ack({ ok: false, reason: err.message });
    }
  });

  // 16) DISCONNECT -----------------------------------------------------------
  // The user closed the tab, lost wifi, or refreshed. Clean up:
  //   - registry: drop this socketId
  //   - presence: if no sockets remain for the user, mark offline (creator)
  //   - calls:    end any in-progress calls so the OTHER party isn't stuck
  socket.on("disconnecting", () => {
    // Before the socket actually leaves its rooms, we can see which streams
    // it was watching and update their counts.
    for (const roomName of socket.rooms) {
      if (roomName.startsWith("stream:")) {
        const callId = roomName.replace("stream:", "");
        // We calculate what the count WILL BE after this socket leaves
        const currentCount = io.sockets.adapter.rooms.get(roomName)?.size || 0;
        const nextCount = Math.max(0, currentCount - 1);

        // Use broadcast.to so the disconnecting socket doesn't get the event
        socket.broadcast.to(roomName).emit("stream:viewer_count", {
          callId,
          count: nextCount
        });
      }
    }
  });

  socket.on("disconnect", async (reason) => {
    const removedUserId = registry.unregister(socket.id);
    if (!removedUserId) return;

    const stillConnected = registry.isUserConnected(removedUserId);
    if (stillConnected) return; // user has another tab open — nothing to do

    if (role === "CREATOR") {
      await availabilityService.setCreatorOffline(removedUserId).catch(() => null);
      io.emit("availability:update", { userId: removedUserId, status: "offline", isOnline: false });
    }

    try {
      const ended = await callsService.endActiveCallsForUser(removedUserId);
      ended.forEach((c) => {
        billingService.stopBilling(c.id);
        const otherUserId = c.callerId === removedUserId ? c.calleeId : c.callerId;
        if (otherUserId) {
          emitToUser(io, otherUserId, "call:ended", {
            callId: c.id,
            endedBy: removedUserId,
            reason: "peer_disconnected",
          });
          if (c.callType !== "LIVESTREAM" && registry.isUserConnected(otherUserId)) {
            availabilityService.setCreatorStatus(otherUserId, "online").then(() => {
              broadcastStatus(io, otherUserId, "online");
            }).catch(() => null);
          }
        }
        // Also tell the world if a livestream just ended via disconnect.
        if (c.callType === "LIVESTREAM") {
          io.emit("stream:ended", { callId: c.id, hostUserId: c.callerId, reason: "host_disconnected" });
          io.emit("availability:update", { userId: c.callerId, status: "offline", isOnline: false });
        }
      });
    } catch (err) {
      console.error("[socket disconnect cleanup]", err.message);
    }

    if (process.env.NODE_ENV === "development") {
      console.log(`[socket] ${removedUserId} disconnected (${reason})`);
    }
  });
};

const broadcastStatus = (io, userId, status, isOnline = true) => {
  io.emit("availability:update", { userId, status, isOnline });
};

export { emitToUser, broadcastStatus };
