import express from "express";
import {
  getRtcToken,
  getRtmToken,
} from "../controllers/agora.controller.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js"
import {rtcTokenSchema,rtmTokenSchema} from '../validations/agora.validation.js'








const router = express.Router();

router.post("/tokens/rtc", authMiddleware, validate(rtcTokenSchema, "body"), getRtcToken);
router.post("/tokens/rtm", authMiddleware,validate(rtmTokenSchema,"body"), getRtmToken);

export default router;
