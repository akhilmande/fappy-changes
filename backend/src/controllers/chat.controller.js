import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import ApiError from "../utils/apiError.js";
import * as chatService from "../services/chat.service.js";
import { getIO } from "../sockets/index.js";
import { emitToUser } from "../sockets/handlers.js";

// GET /calls/:id/messages — load the transcript for a call the requester
// participated in. Used by the chat panel on reconnect and by the call
// history detail screen.
export const getMessages = asyncHandler(async (req, res) => {
  const data = await chatService.getMessagesForCall({
    callId: req.params.id,
    requesterId: req.user.id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return new ApiResponse(200, data, "Messages fetched").send(res);
});

// POST /calls/:id/messages — REST fallback for sending an in-call message
// when the client's socket is temporarily disconnected or timed out.
export const sendCallMessage = asyncHandler(async (req, res) => {
  const { message, recipientId } = await chatService.sendMessage({
    callId: req.params.id,
    senderId: req.user.id,
    body: req.body.body,
  });
  if (recipientId) {
    try {
      emitToUser(getIO(), recipientId, "call:chat:message", {
        ...message,
        clientId: req.body.clientId,
      });
    } catch {
      // ignore if socket layer isn't ready; message is already persisted
    }
  }
  return new ApiResponse(201, message, "Message sent").send(res);
});

// ── DM / Conversation controllers ──────────────────────────────────────────

// POST /chat/conversations  { creatorId }
// Viewers call this to open (or reopen) a conversation with a creator.
export const createOrGetConversation = asyncHandler(async (req, res) => {
  const { creatorId } = req.body;
  const viewerId = req.user.id;

  if (req.user.role !== "VIEWER") {
    throw new ApiError(403, "Only viewers can initiate conversations");
  }

  const conversation = await chatService.getOrCreateConversation(viewerId, creatorId);
  return new ApiResponse(200, conversation, "Conversation ready").send(res);
});

// GET /chat/conversations
// Returns all conversations for the authenticated user (viewer or creator).
export const listConversations = asyncHandler(async (req, res) => {
  const data = await chatService.listConversationsForUser(req.user.id, req.user.role);
  return new ApiResponse(200, data, "Conversations fetched").send(res);
});

// GET /chat/conversations/:conversationId/messages?cursor=&limit=
export const listMessages = asyncHandler(async (req, res) => {
  const data = await chatService.listDmMessages({
    conversationId: req.params.conversationId,
    userId: req.user.id,
    cursor: req.query.cursor,
    limit: req.query.limit,
  });
  return new ApiResponse(200, data, "Messages fetched").send(res);
});

// POST /chat/conversations/:conversationId/messages  { body, clientMsgId }
// REST fallback — sockets are the primary send path.
export const sendMessage = asyncHandler(async (req, res) => {
  const { message } = await chatService.sendDm({
    conversationId: req.params.conversationId,
    senderId: req.user.id,
    senderRole: req.user.role,
    body: req.body.body,
  });
  return new ApiResponse(201, message, "Message sent").send(res);
});

// POST /chat/conversations/:conversationId/read
export const markRead = asyncHandler(async (req, res) => {
  const result = await chatService.markDmConversationRead({
    conversationId: req.params.conversationId,
    userId: req.user.id,
  });
  return new ApiResponse(200, result, "Marked as read").send(res);
});
