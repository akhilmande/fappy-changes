import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  getPlans,
  getMySubscription,
  listMySubscriptions,
  subscribe,
  cancel,
} from "../controllers/subscription.controller.js";
import { subscribeSchema, cancelSubscriptionSchema } from "../validations/subscription.validation.js";

const router = express.Router();

// All subscription endpoints require an authenticated user.
router.use(authMiddleware);

router.get("/plans", getPlans);
router.get("/me", getMySubscription);
router.get("/mine", listMySubscriptions);
router.post("/subscribe", validate(subscribeSchema, "body"), subscribe);
router.post("/cancel", validate(cancelSubscriptionSchema, "body"), cancel);

export default router;
