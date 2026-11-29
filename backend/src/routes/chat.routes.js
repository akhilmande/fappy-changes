import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  createOrGetConversation,
  listConversations,
  listMessages,
  sendMessage,
  markRead,
} from "../controllers/chat.controller.js";
import {
  createConversationSchema,
  conversationIdParamSchema,
  sendDmSchema,
  dmHistoryQuerySchema,
} from "../validations/chat.validation.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/conversations", validate(createConversationSchema, "body"), createOrGetConversation);
router.get("/conversations", listConversations);
router.get(
  "/conversations/:conversationId/messages",
  validate(conversationIdParamSchema, "params"),
  validate(dmHistoryQuerySchema, "query"),
  listMessages
);
router.post(
  "/conversations/:conversationId/messages",
  validate(conversationIdParamSchema, "params"),
  validate(sendDmSchema, "body"),
  sendMessage
);
router.post(
  "/conversations/:conversationId/read",
  validate(conversationIdParamSchema, "params"),
  markRead
);

export default router;
