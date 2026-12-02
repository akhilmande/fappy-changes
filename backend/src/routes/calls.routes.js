import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  initiate,
  getToken,
  updateStatus,
  getHistory,
  getActiveLivestream,
} from "../controllers/calls.controller.js";
import { getMessages, sendCallMessage } from "../controllers/chat.controller.js";
import {
  initiateCallSchema,
  callTokenSchema,
  updateCallStatusSchema,
  callIdParamSchema,
  creatorUserIdParamSchema,
  callHistoryQuerySchema,
} from "../validations/calls.validation.js";
import { messageHistoryQuerySchema, sendCallMessageSchema } from "../validations/chat.validation.js";

const router = express.Router();

// All call endpoints require authentication. Authorization (participant
// checks, host-only mutations) happens inside the service layer.
router.use(authMiddleware);

router.post("/initiate", validate(initiateCallSchema, "body"), initiate);
router.post("/token", validate(callTokenSchema, "body"), getToken);
router.patch(
  "/:id/status",
  validate(callIdParamSchema, "params"),
  validate(updateCallStatusSchema, "body"),
  updateStatus
);
router.get("/history", validate(callHistoryQuerySchema, "query"), getHistory);
router.get(
  "/livestream/:creatorUserId/active",
  validate(creatorUserIdParamSchema, "params"),
  getActiveLivestream
);
router.get(
  "/:id/messages",
  validate(callIdParamSchema, "params"),
  validate(messageHistoryQuerySchema, "query"),
  getMessages
);
router.post(
  "/:id/messages",
  validate(callIdParamSchema, "params"),
  validate(sendCallMessageSchema, "body"),
  sendCallMessage
);

export default router;
