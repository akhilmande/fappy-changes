import Joi from "joi";

export const callIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
}).required();

export const messageHistoryQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
}).required();

export const sendCallMessageSchema = Joi.object({
  body: Joi.string().trim().min(1).max(2000).required(),
  clientId: Joi.string().max(64).optional(),
}).required();

// ── DM / Conversation schemas ──────────────────────────────────────────────

export const createConversationSchema = Joi.object({
  creatorId: Joi.string().uuid().required(),
}).required();

export const conversationIdParamSchema = Joi.object({
  conversationId: Joi.string().uuid().required(),
}).required();

export const sendDmSchema = Joi.object({
  body: Joi.string().trim().min(1).max(2000).required(),
  clientMsgId: Joi.string().max(64).optional(),
}).required();

export const dmHistoryQuerySchema = Joi.object({
  cursor: Joi.string().uuid().optional(),
  limit: Joi.number().integer().min(1).max(100).default(50),
}).required();
