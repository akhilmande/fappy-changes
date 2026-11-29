import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  createPayment,
  verifyPayment,
  getPaymentStatus,
  webhookHandler,
} from "../controllers/payment.controller.js";
import { createPaymentSchema, verifyPaymentSchema } from "../validations/payment.validation.js";

const router = express.Router();

// Webhook is PUBLIC — Jetpe calls it server-to-server and it is authenticated
// by HMAC signature, not a user JWT. Declared before authMiddleware. Jetpe may
// be configured with either /webhook or /callback, so both hit the same handler.
router.post("/webhook", webhookHandler);
router.post("/callback", webhookHandler);
// Some gateways probe the URL with a GET first — answer OK so setup validates.
router.get(["/webhook", "/callback"], (req, res) => res.status(200).json({ ok: true }));

// Everything below requires an authenticated user.
router.use(authMiddleware);

router.post("/create", validate(createPaymentSchema, "body"), createPayment);
router.post("/verify", validate(verifyPaymentSchema, "body"), verifyPayment);
router.get("/status/:orderId", getPaymentStatus);

export default router;
