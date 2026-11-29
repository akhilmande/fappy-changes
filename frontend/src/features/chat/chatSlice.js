import { createSlice } from "@reduxjs/toolkit";

// DM chat slice — persistent 1:1 messaging between a viewer and a creator.
// Distinct from the in-call chat in callsSlice (which is ephemeral per call).

const initialState = {
  // Flat list of conversation summaries, ordered by lastMessageAt desc.
  conversations: [],
  // { [conversationId]: { messages: [], nextCursor: string|null, loaded: boolean } }
  messagesByConversationId: {},
  // { [conversationId]: number }
  unreadByConversationId: {},
  // { [conversationId]: { userId: string, until: number } | null }
  typingByConversationId: {},
  activeConversationId: null,
  status: "idle", // "idle" | "loading" | "error"
  error: null,
};

const chatSlice = createSlice({
  name: "dms",
  initialState,
  reducers: {
    dmStatusSet(state, action) {
      state.status = action.payload;
    },
    dmErrorSet(state, action) {
      state.error = action.payload;
      state.status = "error";
    },
    dmErrorCleared(state) {
      state.error = null;
    },

    // Bulk-replace the conversation list (from GET /chat/conversations).
    conversationsLoaded(state, action) {
      state.conversations = action.payload;
      state.unreadByConversationId = {};
      action.payload.forEach((c) => {
        state.unreadByConversationId[c.id] = c.unreadCount ?? 0;
      });
      state.status = "idle";
    },

    // Upsert a single conversation (e.g. after POST /chat/conversations).
    conversationUpserted(state, action) {
      const conv = action.payload;
      const idx = state.conversations.findIndex((c) => c.id === conv.id);
      if (idx >= 0) {
        state.conversations[idx] = { ...state.conversations[idx], ...conv };
      } else {
        state.conversations.unshift(conv);
      }
      if (!(conv.id in state.unreadByConversationId)) {
        state.unreadByConversationId[conv.id] = 0;
      }
    },

    // Bump lastMessageAt and move conversation to top (from dm:conversation:bump).
    conversationBumped(state, action) {
      const { conversationId, lastMessageAt, lastMessage } = action.payload;
      const idx = state.conversations.findIndex((c) => c.id === conversationId);
      if (idx >= 0) {
        const [conv] = state.conversations.splice(idx, 1);
        conv.lastMessageAt = lastMessageAt;
        if (lastMessage) conv.lastMessagePreview = lastMessage;
        state.conversations.unshift(conv);
      }
    },

    activeConversationSet(state, action) {
      state.activeConversationId = action.payload;
    },

    // Hydrate message history from REST (first load or pagination).
    messagesLoaded(state, action) {
      const { conversationId, messages, nextCursor } = action.payload;
      const bucket = state.messagesByConversationId[conversationId] ?? {
        messages: [],
        nextCursor: null,
        loaded: false,
      };
      // Append older messages (pagination loads older pages).
      const existingIds = new Set(bucket.messages.map((m) => m.id));
      const fresh = messages.filter((m) => !existingIds.has(m.id));
      bucket.messages = [...bucket.messages, ...fresh];
      bucket.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      bucket.nextCursor = nextCursor;
      bucket.loaded = true;
      state.messagesByConversationId[conversationId] = bucket;
    },

    // Optimistic send — prepend before server ack.
    dmMessageQueued(state, action) {
      const { conversationId, message } = action.payload;
      const bucket = state.messagesByConversationId[conversationId] ?? {
        messages: [],
        nextCursor: null,
        loaded: true,
      };
      bucket.messages.push({ ...message, status: "pending" });
      state.messagesByConversationId[conversationId] = bucket;
    },

    // Server confirmed or recipient received (dm:message:new).
    // Replaces pending by clientMsgId, or appends if not found.
    dmMessageAdded(state, action) {
      const { conversationId, message } = action.payload;
      const bucket = state.messagesByConversationId[conversationId];
      if (!bucket) {
        state.messagesByConversationId[conversationId] = {
          messages: [{ ...message, status: "sent" }],
          nextCursor: null,
          loaded: true,
        };
        return;
      }
      const idx = message.clientMsgId
        ? bucket.messages.findIndex((m) => m.clientMsgId === message.clientMsgId)
        : -1;
      if (idx >= 0) {
        bucket.messages[idx] = { ...message, status: "sent" };
      } else if (!bucket.messages.some((m) => m.id === message.id)) {
        bucket.messages.push({ ...message, status: "sent" });
        // Increment unread only for messages from the other party.
        // (The receiving side doesn't know "my userId" here — the component
        //  handles the dm:read emit, and the unread count comes from the API.)
      }
    },

    dmMessageFailed(state, action) {
      const { conversationId, clientMsgId, reason } = action.payload;
      const bucket = state.messagesByConversationId[conversationId];
      if (!bucket) return;
      const msg = bucket.messages.find((m) => m.clientMsgId === clientMsgId);
      if (msg) {
        msg.status = "failed";
        msg.error = reason;
      }
    },

    // dm:typing from socket.
    dmTypingChanged(state, action) {
      const { conversationId, fromUserId, isTyping } = action.payload;
      state.typingByConversationId[conversationId] = isTyping
        ? { userId: fromUserId, until: Date.now() + 4000 }
        : null;
    },

    // dm:read:update — sender's side sees read receipts.
    dmMessagesRead(state, action) {
      const { conversationId, messageIds, readAt } = action.payload;
      const bucket = state.messagesByConversationId[conversationId];
      if (!bucket) return;
      const idSet = new Set(messageIds);
      bucket.messages.forEach((m) => {
        if (idSet.has(m.id)) m.readAt = readAt;
      });
    },

    // Clear unread badge when the user opens the conversation.
    unreadCleared(state, action) {
      state.unreadByConversationId[action.payload] = 0;
    },

    // Increment unread for a conversation (when a new message arrives
    // for a conversation that's not currently open).
    unreadIncremented(state, action) {
      const id = action.payload;
      state.unreadByConversationId[id] = (state.unreadByConversationId[id] ?? 0) + 1;
    },
  },
});

export const {
  dmStatusSet,
  dmErrorSet,
  dmErrorCleared,
  conversationsLoaded,
  conversationUpserted,
  conversationBumped,
  activeConversationSet,
  messagesLoaded,
  dmMessageQueued,
  dmMessageAdded,
  dmMessageFailed,
  dmTypingChanged,
  dmMessagesRead,
  unreadCleared,
  unreadIncremented,
} = chatSlice.actions;

export default chatSlice.reducer;
