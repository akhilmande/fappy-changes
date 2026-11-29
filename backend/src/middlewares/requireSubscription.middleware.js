import ApiError from "../utils/apiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { isSubscribed } from "../services/subscription.service.js";

// Gate for premium features/content: rejects users without a currently-active
// platform subscription. Mount AFTER authMiddleware (needs req.user).
//
// Responds 402 Payment Required (not 403) so the frontend can prompt to
// subscribe — and, importantly, so the axios 401-interceptor doesn't mistake it
// for a dead session and log the user out.
//
// Not wired onto any route yet — content/feature gating lands with those
// features. Import and drop it into a route's middleware chain to enforce.
const requireActiveSubscription = asyncHandler(async (req, res, next) => {
  if (!req.user) throw new ApiError(401, "Not authenticated");
  const active = await isSubscribed(req.user.id);
  if (!active) {
    throw new ApiError(402, "An active subscription is required to access this content");
  }
  next();
});

export default requireActiveSubscription;
