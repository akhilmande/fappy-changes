import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import ApiError from "../utils/apiError.js";
import * as subscriptionService from "../services/subscription.service.js";

// The gateway needs an ABSOLUTE return URL. Prefer the configured CLIENT_URL
// (first entry of a comma-separated list), else fall back to the request's
// Origin/Referer so the user lands back on the same frontend they started from.
const resolveFrontendUrl = (req) => {
  const fromEnv = (process.env.CLIENT_URL || process.env.FRONTEND_URL || "")
    .split(",")[0]
    .trim();
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv.replace(/\/$/, "");

  const referer = req.get("referer");
  const origin = req.get("origin") || (referer ? new URL(referer).origin : "");
  return /^https?:\/\//i.test(origin) ? origin.replace(/\/$/, "") : "";
};

// GET /subscription/plans — catalog of available subscription plans
export const getPlans = asyncHandler(async (req, res) => {
  const plans = subscriptionService.listPlans();
  return new ApiResponse(200, { plans }, "Subscription plans").send(res);
});

// GET /subscription/me — caller's subscription status.
// Optional query ?creatorId=:creatorId checks subscription to that specific creator.
export const getMySubscription = asyncHandler(async (req, res) => {
  const creatorId = req.query.creatorId || null;
  const subscription = await subscriptionService.getSubscription(req.user.id, creatorId);
  return new ApiResponse(200, subscription, "Subscription status").send(res);
});

// GET /subscription/mine — list all subscriptions held by the authenticated fan
export const listMySubscriptions = asyncHandler(async (req, res) => {
  const subscriptions = await subscriptionService.listMySubscriptions(req.user.id);
  return new ApiResponse(200, { subscriptions }, "User subscriptions list").send(res);
});

// POST /subscription/subscribe — start a subscription purchase for a specific creator via gateway.
// Returns { paymentUrl, orderId, ... }; browser redirects to paymentUrl and /payment/verify activates on return.
export const subscribe = asyncHandler(async (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  if (!frontendUrl) {
    throw new ApiError(500, "Frontend URL not configured — set CLIENT_URL to your site origin");
  }

  const result = await subscriptionService.createSubscriptionOrder({
    userId: req.user.id,
    creatorId: req.body.creatorId || null,
    planKey: req.body.planKey,
    mobile: String(req.body.mobile),
    redirectUrl: `${frontendUrl}/payment/verify`,
  });
  return new ApiResponse(200, result, "Subscription order created").send(res);
});

// POST /subscription/cancel — stop automatic renewal for a subscription. Access remains
// until current paid period ends.
export const cancel = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.cancelSubscription(req.user.id, {
    creatorId: req.body.creatorId || null,
    subscriptionId: req.body.subscriptionId || null,
  });
  return new ApiResponse(200, subscription, "Subscription cancelled").send(res);
});
