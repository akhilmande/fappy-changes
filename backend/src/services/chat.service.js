import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";

// In-call chat. Scoped to a single Call row. Two callers (the call's caller
// and callee) are the only authorised senders/readers — everyone else gets
// 403, including a creator viewing someone else's call history.

const MESSAGE_PUBLIC_FIELDS = {
  id: true,
  callId: true,
  senderId: true,
  body: true,
  createdAt: true,
  readAt: true,
};

const TERMINAL_STATUSES = new Set(["REJECTED", "MISSED", "ENDED", "CANCELLED"]);

const findCallOrThrow = async (callId) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    select: { id: true, callerId: true, calleeId: true, status: true, callType: true },
  });
  if (!call) throw new ApiError(404, "Call not found");
  return call;
};

const assertParticipant = (call, userId) => {
  if (call.callerId !== userId && call.calleeId !== userId) {
    throw new ApiError(403, "You are not a participant of this call");
  }
};

// Persist a message and return it ready to fan out over sockets. We refuse
// to write into a terminal call so chat can't continue after hangup — the
// transcript is frozen at end-of-call.
export const sendMessage = async ({ callId, senderId, body }) => {
  const trimmed = (body || "").toString().trim();
  if (!trimmed) throw new ApiError(400, "Message body required");
  if (trimmed.length > 2000) throw new ApiError(400, "Message exceeds 2000 chars");

  const call = await findCallOrThrow(callId);
  assertParticipant(call, senderId);

  if (TERMINAL_STATUSES.has(call.status)) {
    throw new ApiError(409, `Call is ${call.status.toLowerCase()} — cannot send messages`);
  }

  const recipientId = call.callerId === senderId ? call.calleeId : call.callerId;

  const message = await prisma.callMessage.create({
    data: { callId, senderId, body: trimmed },
    select: MESSAGE_PUBLIC_FIELDS,
  });

  return { message, recipientId };
};

// Mark all unread messages addressed to the requester (i.e., not sent by them)
// as read. Returns the IDs touched so the sender can update their "seen" UI.
export const markMessagesRead = async ({ callId, readerId }) => {
  const call = await findCallOrThrow(callId);
  assertParticipant(call, readerId);

  const unread = await prisma.callMessage.findMany({
    where: { callId, readAt: null, senderId: { not: readerId } },
    select: { id: true, senderId: true },
  });

  if (unread.length === 0) {
    const otherUserId = call.callerId === readerId ? call.calleeId : call.callerId;
    return { messageIds: [], senderId: otherUserId };
  }

  const now = new Date();
  await prisma.callMessage.updateMany({
    where: { id: { in: unread.map((m) => m.id) } },
    data: { readAt: now },
  });

  return {
    messageIds: unread.map((m) => m.id),
    senderId: unread[0].senderId,
    readAt: now,
  };
};

// ── DM / Conversation service ──────────────────────────────────────────────

const DM_PUBLIC_FIELDS = {
  id: true,
  conversationId: true,
  senderId: true,
  senderRole: true,
  body: true,
  readAt: true,
  createdAt: true,
};

const findConversationOrThrow = async (conversationId) => {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, viewerId: true, creatorId: true },
  });
  if (!conv) throw new ApiError(404, "Conversation not found");
  return conv;
};

const assertDmParticipant = (conv, userId) => {
  if (conv.viewerId !== userId && conv.creatorId !== userId) {
    throw new ApiError(403, "You are not a participant of this conversation");
  }
};

// Get or create the single conversation between a viewer and a creator.
// Idempotent — safe to call on every "open chat" action.
export const getOrCreateConversation = async (viewerId, creatorId) => {
  const existing = await prisma.conversation.findUnique({
    where: { viewerId_creatorId: { viewerId, creatorId } },
  });
  if (existing) return existing;

  // Verify the creator exists and has the CREATOR role.
  const creator = await prisma.user.findUnique({
    where: { id: creatorId },
    select: { id: true, role: true },
  });
  if (!creator || creator.role !== "CREATOR") {
    throw new ApiError(404, "Creator not found");
  }

  return prisma.conversation.create({
    data: { viewerId, creatorId },
  });
};

// List all conversations for a user, ordered by most recent message.
// Each item includes the last message body for the inbox preview.
export const listConversationsForUser = async (userId, role) => {
  const where =
    role === "CREATOR" ? { creatorId: userId } : { viewerId: userId };

  const conversations = await prisma.conversation.findMany({
    where,
    orderBy: { lastMessageAt: "desc" },
    select: {
      id: true,
      viewerId: true,
      creatorId: true,
      lastMessageAt: true,
      createdAt: true,
      viewer: { select: { id: true, name: true, avatarUrl: true } },
      creator: { select: { id: true, name: true, avatarUrl: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { body: true, senderId: true, createdAt: true, readAt: true },
      },
    },
  });

  // Attach unread count (messages from the other party not yet read).
  const withUnread = await Promise.all(
    conversations.map(async (conv) => {
      const unread = await prisma.directMessage.count({
        where: {
          conversationId: conv.id,
          senderId: { not: userId },
          readAt: null,
        },
      });
      return { ...conv, unreadCount: unread };
    })
  );

  return withUnread;
};

// Cursor-paginated message history, newest-first (client reverses for display).
// cursor is the id of the oldest message already loaded; omit for first page.
export const listDmMessages = async ({ conversationId, userId, cursor, limit = 50 }) => {
  const conv = await findConversationOrThrow(conversationId);
  assertDmParticipant(conv, userId);

  const take = Math.min(limit, 100);
  const where = { conversationId };
  if (cursor) {
    where.id = { lt: cursor };
  }

  const messages = await prisma.directMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
    select: DM_PUBLIC_FIELDS,
  });

  return {
    messages,
    nextCursor: messages.length === take ? messages[messages.length - 1].id : null,
  };
};

// Persist a DM and bump lastMessageAt on the conversation.
export const sendDm = async ({ conversationId, senderId, senderRole, body }) => {
  const trimmed = (body || "").toString().trim();
  if (!trimmed) throw new ApiError(400, "Message body required");
  if (trimmed.length > 2000) throw new ApiError(400, "Message exceeds 2000 chars");

  const conv = await findConversationOrThrow(conversationId);
  assertDmParticipant(conv, senderId);

  const now = new Date();
  const [message] = await prisma.$transaction([
    prisma.directMessage.create({
      data: { conversationId, senderId, senderRole, body: trimmed },
      select: DM_PUBLIC_FIELDS,
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: now },
    }),
  ]);

  const recipientId = conv.viewerId === senderId ? conv.creatorId : conv.viewerId;
  return { message, recipientId, conv };
};

// Mark all unread messages from the other party as read.
export const markDmConversationRead = async ({ conversationId, userId }) => {
  const conv = await findConversationOrThrow(conversationId);
  assertDmParticipant(conv, userId);

  const unread = await prisma.directMessage.findMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    select: { id: true, senderId: true },
  });

  if (unread.length === 0) return { messageIds: [], senderId: null };

  const now = new Date();
  await prisma.directMessage.updateMany({
    where: { id: { in: unread.map((m) => m.id) } },
    data: { readAt: now },
  });

  return { messageIds: unread.map((m) => m.id), senderId: unread[0].senderId, readAt: now };
};

// Auth gate for socket typing events — returns recipientId or null.
export const resolveDmPeer = async ({ conversationId, requesterId }) => {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { viewerId: true, creatorId: true },
  });
  if (!conv) return null;
  if (conv.viewerId !== requesterId && conv.creatorId !== requesterId) return null;
  return conv.viewerId === requesterId ? conv.creatorId : conv.viewerId;
};

// Participant gate for ephemeral events (chat:typing). Returns the OTHER
// participant's userId, or null if the call is terminal / the requester
// isn't a participant. Doesn't throw — typing failures should be silent.
export const resolveCallPeer = async ({ callId, requesterId }) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    select: { callerId: true, calleeId: true, status: true },
  });
  if (!call) return null;
  if (TERMINAL_STATUSES.has(call.status)) return null;
  if (call.callerId !== requesterId && call.calleeId !== requesterId) return null;
  return call.callerId === requesterId ? call.calleeId : call.callerId;
};

// Paginated message history for a call (REST GET /calls/:id/messages).
// Used on reconnect to rehydrate the chat panel and on the call-detail page
// to replay the transcript.
export const getMessagesForCall = async ({ callId, requesterId, page = 1, limit = 50 }) => {
  const call = await findCallOrThrow(callId);
  assertParticipant(call, requesterId);

  const skip = (page - 1) * limit;
  const [total, messages] = await Promise.all([
    prisma.callMessage.count({ where: { callId } }),
    prisma.callMessage.findMany({
      where: { callId },
      orderBy: { createdAt: "asc" },
      skip,
      take: limit,
      select: MESSAGE_PUBLIC_FIELDS,
    }),
  ]);

  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    messages,
  };
};
