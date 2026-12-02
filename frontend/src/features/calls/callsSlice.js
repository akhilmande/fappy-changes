import { createSlice } from "@reduxjs/toolkit";

// callsSlice owns the EPHEMERAL UI state for calls — what the user sees
// on screen right now. Persistent data (history) is fetched on-demand via
// the API; we don't cache it here to keep the slice small.
//
// Three concepts:
//   incomingCall — a ringing call we received and haven't answered yet
//   activeCall   — a call we are currently in (post-accept, joined to Agora)
//   outgoingCall — a call we initiated, waiting for the other side to pick up

const initialState = {
  // { callId, channelName, callerId, callerName, callType }
  incomingCall: null,
  // { callId, channelName, calleeUserId, calleeName, callType, status: "calling" | "ringing" }
  outgoingCall: null,
  // { callId, channelName, callType, role: "publisher" | "subscriber", peerUserId }
  activeCall: null,
  // In-call chat. Reset whenever activeCall changes.
  // messages: [{ id, callId, senderId, body, createdAt, readAt, status?: "pending"|"sent"|"failed", clientId? }]
  // typingPeer: { userId, until } | null
  chat: {
    messages: [],
    typingPeer: null,
  },
  // Soft error surface for transient call problems (no participant, peer disconnected, etc.)
  error: null,
  // Live points moved on the CURRENT active call (pushed from the billing
  // engine via the "call:billing" socket event). Viewer reads it as "spent",
  // creator as "earned". Reset whenever the active call changes.
  callBilledPoints: 0,
  // Promotional free window on the CURRENT active call, when one was granted
  // ({ freeSeconds, endsAt, ended }). Null when the call is billed from t=0.
  freePeriod: null,
  // Call summary after a call completes ({ callId, peerName, peerAvatar, durationSec, points, callType, role, peerUserId })
  callSummary: null,
};

const callsSlice = createSlice({
  name: "calls",
  initialState,
  reducers: {
    // Triggered by socket "call:incoming" event.
    incomingCallReceived(state, action) {
      // If we're already in a call, ignore — the user can't pick up a second one.
      if (state.activeCall || state.incomingCall) return;
      state.incomingCall = action.payload;
    },
    // Triggered when the user clicks Accept OR by the timeout firing.
    incomingCallCleared(state) {
      state.incomingCall = null;
    },
    // Set by the caller after POST /calls/initiate succeeds.
    outgoingCallStarted(state, action) {
      state.outgoingCall = action.payload;
    },
    outgoingCallStatusChanged(state, action) {
      if (state.outgoingCall) state.outgoingCall.status = action.payload;
    },
    outgoingCallCleared(state) {
      state.outgoingCall = null;
    },
    // Set when both sides have agreed and we're joining the Agora channel.
    activeCallStarted(state, action) {
      state.activeCall = action.payload;
      state.outgoingCall = null;
      state.incomingCall = null;
      state.callSummary = null;
      state.callBilledPoints = 0;
      state.freePeriod = null;
      // Fresh call -> fresh transcript. History fetch will fill it in if any.
      state.chat = { messages: [], typingPeer: null };
    },
    activeCallEnded(state) {
      state.activeCall = null;
      state.callBilledPoints = 0;
      state.freePeriod = null;
      state.chat = { messages: [], typingPeer: null };
    },
    callSummarySet(state, action) {
      state.callSummary = action.payload;
    },
    callSummaryCleared(state) {
      state.callSummary = null;
    },
    // Running per-call points pushed from the billing engine ("call:billing").
    callBillingUpdated(state, action) {
      const { callId, points } = action.payload;
      if (state.activeCall?.callId === callId) {
        state.callBilledPoints = points;
      }
    },
    // Promotional free talk time on this call. `endsAt` is computed client-side
    // from the server's window so the in-call UI can run a countdown without a
    // tick from the server every second.
    callFreePeriodStarted(state, action) {
      const { callId, freeSeconds } = action.payload;
      if (state.activeCall?.callId === callId) {
        state.freePeriod = { freeSeconds, endsAt: Date.now() + freeSeconds * 1000, ended: false };
      }
    },
    callFreePeriodEnded(state, action) {
      const { callId } = action.payload;
      if (state.activeCall?.callId === callId && state.freePeriod) {
        state.freePeriod = { ...state.freePeriod, ended: true };
      }
    },
    callsErrorSet(state, action) {
      state.error = action.payload;
    },
    callsErrorCleared(state) {
      state.error = null;
    },

    // CHAT --------------------------------------------------------------
    // Bulk hydrate from REST /calls/:id/messages on join/reconnect.
    chatHistoryLoaded(state, action) {
      const { callId, messages } = action.payload;
      if (!state.activeCall || state.activeCall.callId !== callId) return;
      const loaded = messages.map((m) => ({ ...m, status: "sent" }));
      const loadedIds = new Set(loaded.map((m) => m.id));
      const unsynced = state.chat.messages.filter(
        (m) => !loadedIds.has(m.id) && (m.status === "pending" || m.status === "failed")
      );
      state.chat.messages = [...loaded, ...unsynced];
    },
    // Optimistic add — sender appends before the server acks (or updates on retry).
    chatMessageQueued(state, action) {
      const { callId, message } = action.payload;
      if (!state.activeCall || state.activeCall.callId !== callId) return;
      const existing = state.chat.messages.find((m) => m.clientId && m.clientId === message.clientId);
      if (existing) {
        existing.status = "pending";
        delete existing.error;
      } else {
        state.chat.messages.push({ ...message, status: "pending" });
      }
    },
    // Server returned the persisted row (or the recipient received it).
    // Replace by clientId if present (sender flow), else append (recipient).
    chatMessageAdded(state, action) {
      const { callId, message } = action.payload;
      if (!state.activeCall || state.activeCall.callId !== callId) return;
      const idx = message.clientId
        ? state.chat.messages.findIndex((m) => m.clientId === message.clientId)
        : -1;
      if (idx >= 0) {
        state.chat.messages[idx] = { ...message, status: "sent" };
      } else if (!state.chat.messages.some((m) => m.id === message.id)) {
        state.chat.messages.push({ ...message, status: "sent" });
      }
    },
    chatMessageFailed(state, action) {
      const { clientId, reason } = action.payload;
      const msg = state.chat.messages.find((m) => m.clientId === clientId);
      if (msg) {
        msg.status = "failed";
        msg.error = reason;
      }
    },
    chatTypingChanged(state, action) {
      const { callId, fromUserId, isTyping } = action.payload;
      if (!state.activeCall || state.activeCall.callId !== callId) return;
      state.chat.typingPeer = isTyping
        ? { userId: fromUserId, until: Date.now() + 4000 }
        : null;
    },
    chatMessagesRead(state, action) {
      const { callId, messageIds, readAt } = action.payload;
      if (!state.activeCall || state.activeCall.callId !== callId) return;
      const idSet = new Set(messageIds);
      state.chat.messages.forEach((m) => {
        if (idSet.has(m.id)) m.readAt = readAt;
      });
    },
  },
});

export const {
  incomingCallReceived,
  incomingCallCleared,
  outgoingCallStarted,
  outgoingCallStatusChanged,
  outgoingCallCleared,
  activeCallStarted,
  activeCallEnded,
  callSummarySet,
  callSummaryCleared,
  callBillingUpdated,
  callFreePeriodStarted,
  callFreePeriodEnded,
  callsErrorSet,
  callsErrorCleared,
  chatHistoryLoaded,
  chatMessageQueued,
  chatMessageAdded,
  chatMessageFailed,
  chatTypingChanged,
  chatMessagesRead,
} = callsSlice.actions;

export default callsSlice.reducer;
