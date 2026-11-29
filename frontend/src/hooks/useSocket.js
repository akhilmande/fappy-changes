import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  connectSocket,
  disconnectSocket,
  getSocket,
  onSocketInstanceChange,
} from "../services/socket";
import { availabilityApi, chatApi } from "../api/client";
import {
  incomingCallReceived,
  incomingCallCleared,
  outgoingCallCleared,
  activeCallStarted,
  activeCallEnded,
  callSummarySet,
  callBillingUpdated,
  callFreePeriodStarted,
  callFreePeriodEnded,
  callsErrorSet,
  chatMessageAdded,
  chatTypingChanged,
  chatMessagesRead,
} from "../features/calls/callsSlice";
import { streamChatReceived, streamChatCleared } from "../features/calls/streamChatSlice";
import {
  dmMessageAdded,
  dmTypingChanged,
  dmMessagesRead,
  conversationBumped,
  unreadIncremented,
  conversationsLoaded,
} from "../features/chat/chatSlice";
import { fetchWallet, balanceSet, lowBalanceFlagged } from "../features/wallet/walletSlice";
import { fetchFollowingIds, followerCountSet } from "../features/follow/followSlice";
import { toastShown } from "../features/ui/toastSlice";

// Heartbeat cadence — must be < the server-side HEARTBEAT_TTL_SECONDS (60s).
// 30s gives one missed beat of slack before the creator drops offline.
const CREATOR_HEARTBEAT_MS = 30_000;

// useSocket connects the singleton socket once when the user is authenticated
// and wires server events into Redux. Mount it ONCE near the root (we mount
// it in <App />). Mounting it in multiple places is safe (the socket is a
// singleton) but wastes listener registrations.
//
// The hook does NOT return the socket — components that need to emit can
// import { getSocket, emitWithAck } directly from services/socket.

const useSocket = () => {
  const dispatch = useDispatch();
  const { token, user, initialized } = useSelector((state) => state.auth);
  const outgoingCall = useSelector((state) => state.calls.outgoingCall);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const callBilledPoints = useSelector((state) => state.calls.callBilledPoints);
  const activeConversationId = useSelector((state) => state.dms.activeConversationId);

  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  const callBilledPointsRef = useRef(callBilledPoints);
  callBilledPointsRef.current = callBilledPoints;

  // The live socket instance. Kept in state (not read ad hoc via getSocket())
  // so the event-wiring effect below re-runs whenever the instance is replaced
  // — otherwise its listeners stay attached to a discarded socket and the user
  // stops receiving call:incoming / call:accepted entirely.
  //
  // This subscription MUST be declared before the connect effect: effects run
  // in declaration order, so it is listening by the time connectSocket() below
  // creates the socket and announces it.
  const [socketInstance, setSocketInstance] = useState(getSocket);
  useEffect(() => onSocketInstanceChange(setSocketInstance), []);

  // 1) Connect/disconnect lifecycle tied to the token.
  useEffect(() => {
    if (!token || !initialized) return undefined;

    const socket = connectSocket(token);
    if (!socket) return undefined;

    return () => {
      // Note: we DON'T disconnect on cleanup — that would tear down the
      // socket every time auth state changes. We only disconnect when the
      // user logs out, which is handled by the explicit useEffect below.
    };
  }, [token, initialized]);

  // 2) Disconnect on logout (token cleared).
  useEffect(() => {
    if (!token) {
      disconnectSocket();
    }
  }, [token]);

  // 2b) Creator heartbeat — keep the Redis presence TTL alive while the tab
  // is open. The socket's connect already fires the first heartbeat; this
  // interval is what holds them online beyond 60s.
  useEffect(() => {
    if (!token || !user || user.role !== "creator") return undefined;

    // Fire one immediately so the badge flips to "online" without waiting 30s.
    availabilityApi.heartbeat(token).catch(() => null);

    const interval = setInterval(() => {
      availabilityApi.heartbeat(token).catch(() => null);
    }, CREATOR_HEARTBEAT_MS);

    return () => clearInterval(interval);
  }, [token, user]);

  // 2c) Load DM conversations once on login so the unread message badge is
  // populated app-wide (not just after the user opens the inbox).
  useEffect(() => {
    if (!token || !user) return;
    chatApi
      .listConversations(token)
      .then(({ data }) => dispatch(conversationsLoaded(data.data)))
      .catch(() => null);
  }, [dispatch, token, user]);

  // 2d) Load the wallet balance once on login so the header badge is accurate
  // before any call. Live updates during a call arrive via wallet:update below.
  useEffect(() => {
    if (!token || !user) return;
    dispatch(fetchWallet());
  }, [dispatch, token, user]);

  // 2e) Load the set of creators this user follows, once on login, so every
  // Follow button (feed cards, profiles, lists) renders in the right state
  // without a status request per card.
  useEffect(() => {
    if (!token || !user) return;
    dispatch(fetchFollowingIds());
  }, [dispatch, token, user]);

  // 3) Wire server events to Redux. We re-register every time the user or
  //    outgoingCall changes so the handlers see fresh state without stale
  //    closures. The off()/on() pair is cheap.
  useEffect(() => {
    const socket = socketInstance;
    if (!socket || !user) return undefined;

    const onIncomingCall = (payload) => {
      dispatch(incomingCallReceived(payload));
    };

    const onCallAccepted = ({ callId, channelName }) => {
      // We're the caller. Move into active state and let the Agora hook join.
      if (outgoingCall?.callId === callId) {
        dispatch(
          activeCallStarted({
            callId,
            channelName,
            callType: outgoingCall.callType || "PRIVATE_CALL",
            role: "publisher",
            peerUserId: outgoingCall.calleeUserId,
            peerName: outgoingCall.calleeName,
          })
        );
      }
    };

    const onCallRejected = ({ callId }) => {
      if (outgoingCall?.callId === callId) {
        dispatch(outgoingCallCleared());
        dispatch(callsErrorSet("Call was declined"));
      }
    };

    const onCallCancelled = ({ callId }) => {
      // The remote caller cancelled before we picked up.
      dispatch(incomingCallCleared());
      dispatch(callsErrorSet("Caller cancelled the call"));
    };

    const onCallEnded = ({ callId, reason, durationSec, rateSnapshotPerMinute }) => {
      const currentCall = activeCallRef.current;
      const billedPts = callBilledPointsRef.current;

      if (currentCall && (currentCall.callId === callId || !callId)) {
        dispatch(
          callSummarySet({
            callId: currentCall.callId,
            peerName: currentCall.peerName || "Participant",
            peerUserId: currentCall.peerUserId,
            callType: currentCall.callType || "PRIVATE_CALL",
            role: currentCall.role,
            durationSec: typeof durationSec === "number" ? durationSec : 0,
            points: billedPts || 0,
            reason,
          })
        );
      }

      dispatch(activeCallEnded());
      dispatch(incomingCallCleared());
      if (outgoingCall?.callId === callId) {
        dispatch(outgoingCallCleared());
      }
      if (reason === "peer_disconnected") {
        dispatch(callsErrorSet("The other user disconnected"));
      } else if (reason === "insufficient_balance") {
        dispatch(callsErrorSet("Call ended — you ran out of points. Top up to keep calling."));
      }
    };

    // Stream events are global broadcasts — components listening for live
    // status (CreatorStatusBadge, LiveStreamPlayer) read these via window
    // CustomEvents to avoid an explosion of subscribers. Cheap and decoupled.
    const onStreamStarted = (payload) => {
      window.dispatchEvent(new CustomEvent("stream:started", { detail: payload }));
    };
    const onStreamEnded = (payload) => {
      window.dispatchEvent(new CustomEvent("stream:ended", { detail: payload }));
      // Free the live-chat feed for this stream now that it's actually over.
      if (payload?.callId) dispatch(streamChatCleared(payload.callId));
    };

    // Live-stream chat — broadcast to everyone in the stream room (host +
    // viewers), including the sender (reconciled by clientId in the slice).
    const onStreamChat = (payload) => {
      dispatch(streamChatReceived({ callId: payload.callId, message: payload }));
    };

    // Live-stream gift: reuse the chat feed so it shows inline, tagging the
    // message with a `gift` object the StreamChat component renders specially
    // (highlighted row + floating animation). Wallet balances update via the
    // separate wallet:update event below.
    const onStreamGift = (payload) => {
      dispatch(
        streamChatReceived({
          callId: payload.callId,
          message: {
            id: payload.id,
            callId: payload.callId,
            senderId: payload.senderId,
            senderName: payload.senderName,
            senderAvatar: payload.senderAvatar,
            createdAt: payload.createdAt,
            clientId: payload.clientId,
            gift: {
              key: payload.giftKey,
              label: payload.label,
              emoji: payload.emoji,
              value: payload.value,
            },
          },
        })
      );
    };

    // In-call chat: the recipient gets `call:chat:message`, both sides get
    // typing/read events. We just drop them into Redux; the chat panel reads
    // from there.
    const onChatMessage = (payload) => {
      dispatch(chatMessageAdded({ callId: payload.callId, message: payload }));
    };
    const onChatTyping = (payload) => {
      dispatch(chatTypingChanged(payload));
    };
    const onChatRead = (payload) => {
      dispatch(chatMessagesRead(payload));
    };

    // DM events — 1:1 persistent messages between viewer and creator.
    // dm:message:new is room-scoped (only delivered to participants who have
    // joined the conversation room, i.e. are looking at it), so it just adds
    // the live message. Unread is handled by the bump below, which reaches
    // every recipient regardless of which page they're on.
    const onDmMessageNew = (payload) => {
      dispatch(dmMessageAdded({ conversationId: payload.conversationId, message: payload }));
    };
    const onDmTyping = (payload) => {
      dispatch(dmTypingChanged(payload));
    };
    const onDmReadUpdate = (payload) => {
      dispatch(dmMessagesRead(payload));
    };
    // dm:conversation:bump is delivered to BOTH participants' personal sockets
    // (even when they haven't joined the room). This is the reliable signal for
    // the unread/notification badge: if the new message is from the peer and
    // we're not currently viewing that conversation, bump the unread count.
    const onDmConversationBump = (payload) => {
      dispatch(conversationBumped(payload));
      const fromPeer =
        payload.lastMessage?.senderId && payload.lastMessage.senderId !== user?.id;
      if (fromPeer && activeConversationId !== payload.conversationId) {
        dispatch(unreadIncremented(payload.conversationId));
      }
    };

    // Wallet events — the per-minute billing ticker pushes the new balance each
    // minute, and warns when the next minute can't be afforded.
    const onWalletUpdate = ({ balance }) => {
      dispatch(balanceSet(balance));
    };
    const onWalletLowBalance = ({ balance }) => {
      dispatch(lowBalanceFlagged(balance));
    };
    const onCallBilling = (payload) => {
      dispatch(callBillingUpdated(payload));
    };

    // Promotional free talk time granted / expired on the active call.
    const onFreePeriod = (payload) => dispatch(callFreePeriodStarted(payload));
    const onFreePeriodEnded = (payload) => dispatch(callFreePeriodEnded(payload));

    // A viewer just followed this creator. Only creators ever receive it, so
    // the count being updated is always our own.
    const onNewFollower = (payload) => {
      dispatch(
        followerCountSet({ creatorUserId: user.id, followerCount: payload.followerCount }),
      );
      dispatch(
        toastShown({
          type: "success",
          message: `${payload.followerName || "Someone"} started following you`,
        }),
      );
    };

    socket.on("call:incoming", onIncomingCall);
    socket.on("call:accepted", onCallAccepted);
    socket.on("call:rejected", onCallRejected);
    socket.on("call:cancelled", onCallCancelled);
    socket.on("call:ended", onCallEnded);
    socket.on("stream:started", onStreamStarted);
    socket.on("stream:ended", onStreamEnded);
    socket.on("stream:chat", onStreamChat);
    socket.on("stream:gift", onStreamGift);
    socket.on("call:chat:message", onChatMessage);
    socket.on("call:chat:typing", onChatTyping);
    socket.on("call:chat:read", onChatRead);
    socket.on("dm:message:new", onDmMessageNew);
    socket.on("dm:typing", onDmTyping);
    socket.on("dm:read:update", onDmReadUpdate);
    socket.on("dm:conversation:bump", onDmConversationBump);
    socket.on("wallet:update", onWalletUpdate);
    socket.on("wallet:low_balance", onWalletLowBalance);
    socket.on("call:billing", onCallBilling);
    socket.on("call:free_period", onFreePeriod);
    socket.on("call:free_period_ended", onFreePeriodEnded);
    socket.on("follow:new", onNewFollower);

    return () => {
      socket.off("call:incoming", onIncomingCall);
      socket.off("call:accepted", onCallAccepted);
      socket.off("call:rejected", onCallRejected);
      socket.off("call:cancelled", onCallCancelled);
      socket.off("call:ended", onCallEnded);
      socket.off("stream:started", onStreamStarted);
      socket.off("stream:ended", onStreamEnded);
      socket.off("stream:chat", onStreamChat);
      socket.off("stream:gift", onStreamGift);
      socket.off("call:chat:message", onChatMessage);
      socket.off("call:chat:typing", onChatTyping);
      socket.off("call:chat:read", onChatRead);
      socket.off("dm:message:new", onDmMessageNew);
      socket.off("dm:typing", onDmTyping);
      socket.off("dm:read:update", onDmReadUpdate);
      socket.off("dm:conversation:bump", onDmConversationBump);
      socket.off("wallet:update", onWalletUpdate);
      socket.off("wallet:low_balance", onWalletLowBalance);
      socket.off("call:billing", onCallBilling);
      socket.off("call:free_period", onFreePeriod);
      socket.off("call:free_period_ended", onFreePeriodEnded);
      socket.off("follow:new", onNewFollower);
    };
    // outgoingCall and activeConversationId: needed for fresh closure comparisons.
    // socketInstance: rebind if the socket is ever replaced (e.g. re-login).
  }, [dispatch, user, outgoingCall, activeConversationId, socketInstance]);
};

export default useSocket;
