import { createSlice } from "@reduxjs/toolkit";

// streamChatSlice owns the EPHEMERAL live-stream chat feed. Unlike 1:1 call
// chat (callsSlice), stream chat is broadcast to a room and never persisted —
// a viewer who joins late sees only messages from then on, and nothing is
// rehydrated on reconnect. State is keyed by callId so the broadcast and player
// views can each render the feed for the stream they're watching.
//
// To stop unbounded memory growth on long streams we keep only the last
// MAX_MESSAGES per stream (oldest are dropped — they've already scrolled away).

const MAX_MESSAGES = 150;

const initialState = {
  // { [callId]: [{ id, callId, senderId, senderName, senderAvatar, body,
  //               createdAt, clientId?, status?: "pending"|"sent" }] }
  byCallId: {},
};

const streamChatSlice = createSlice({
  name: "streamChat",
  initialState,
  reducers: {
    // Optimistic add — the sender appends before the server echoes it back.
    streamChatQueued(state, action) {
      const { callId, message } = action.payload;
      if (!state.byCallId[callId]) state.byCallId[callId] = [];
      const list = state.byCallId[callId];
      list.push({ ...message, status: "pending" });
      if (list.length > MAX_MESSAGES) list.splice(0, list.length - MAX_MESSAGES);
    },
    // A broadcast arrived. If it matches our own optimistic message (by
    // clientId), reconcile it in place; otherwise append. De-dupe by id so a
    // message can't show twice.
    streamChatReceived(state, action) {
      const { callId, message } = action.payload;
      if (!state.byCallId[callId]) state.byCallId[callId] = [];
      const list = state.byCallId[callId];
      const idx = message.clientId
        ? list.findIndex((m) => m.clientId === message.clientId)
        : -1;
      if (idx >= 0) {
        list[idx] = { ...message, status: "sent" };
      } else if (!list.some((m) => m.id === message.id)) {
        list.push({ ...message, status: "sent" });
      }
      if (list.length > MAX_MESSAGES) list.splice(0, list.length - MAX_MESSAGES);
    },
    // Mark an optimistic message as failed (ack rejected / timed out) so the UI
    // can show a retry affordance.
    streamChatFailed(state, action) {
      const { callId, clientId, reason } = action.payload;
      const list = state.byCallId[callId];
      if (!list) return;
      const msg = list.find((m) => m.clientId === clientId);
      if (msg) {
        msg.status = "failed";
        msg.error = reason;
      }
    },
    // Drop a stream's feed when it ends / the viewer leaves, freeing memory.
    streamChatCleared(state, action) {
      const callId = action.payload;
      delete state.byCallId[callId];
    },
  },
});

export const {
  streamChatQueued,
  streamChatReceived,
  streamChatFailed,
  streamChatCleared,
} = streamChatSlice.actions;

export default streamChatSlice.reducer;
