import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  heartbeat,
  goOffline,
  updateStatus,
  getOnlineCreators,
  getCount,
  checkCreatorStatus,
} from "../controllers/availability.controller.js";
import {
  listOnlineQuerySchema,
  userIdParamSchema,
  updateStatusSchema,
} from "../validations/availability.validation.js";

const router = express.Router();

const creatorOnly = [authMiddleware, requireRole("CREATOR")];

router.post("/heartbeat", ...creatorOnly, heartbeat);
router.post("/offline", ...creatorOnly, goOffline);
router.patch("/status", ...creatorOnly, validate(updateStatusSchema, "body"), updateStatus);

router.get("/online", validate(listOnlineQuerySchema, "query"), getOnlineCreators);
router.get("/count", getCount);
router.get("/status/:userId", validate(userIdParamSchema, "params"), checkCreatorStatus);

export default router;
