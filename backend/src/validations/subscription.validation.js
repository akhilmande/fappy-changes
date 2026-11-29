import Joi from "joi";

// POST /subscription/subscribe — buy a subscription plan via the gateway.
// Optional creatorId attaches the subscription directly to that creator.
// planKey defaults to "monthly" when omitted.
export const subscribeSchema = Joi.object({
  creatorId: Joi.string().uuid().optional().allow(null, ""),
  planKey: Joi.string().max(40).default("monthly"),
  mobile: Joi.string()
    .pattern(/^\d{10}$/)
    .required()
    .messages({ "string.pattern.base": "A valid 10-digit mobile number is required" }),
}).required();

export const cancelSubscriptionSchema = Joi.object({
  creatorId: Joi.string().uuid().optional().allow(null, ""),
  subscriptionId: Joi.string().uuid().optional().allow(null, ""),
}).optional();
