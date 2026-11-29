import Joi from "joi";

// POST /payments/create — buy `points` of wallet credit via the gateway. The
// gateway (Jetpe/UPI) requires a 10-digit customer mobile. Cap mirrors the
// wallet top-up cap so a single order can't mint an absurd balance.
export const createPaymentSchema = Joi.object({
  points: Joi.number().integer().min(1).max(100000).required(),
  mobile: Joi.string()
    .pattern(/^\d{10}$/)
    .required()
    .messages({ "string.pattern.base": "A valid 10-digit mobile number is required" }),
}).required();

// POST /payments/verify — confirm a specific order after the redirect.
export const verifyPaymentSchema = Joi.object({
  orderId: Joi.string().max(80).required(),
}).required();
