import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import ApiError from "../utils/apiError.js";
import * as paymentService from "../services/payment.service.js";
import { verifyJetpeSignature } from "../services/jetpe.service.js";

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

// POST /payments/create — start a wallet top-up via the gateway.
export const createPayment = asyncHandler(async (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  if (!frontendUrl) {
    throw new ApiError(500, "Frontend URL not configured — set CLIENT_URL to your site origin");
  }

  const result = await paymentService.createTopUpOrder({
    userId: req.user.id,
    points: req.body.points,
    mobile: String(req.body.mobile),
    redirectUrl: `${frontendUrl}/payment/verify`,
  });
  return new ApiResponse(200, result, "Payment order created").send(res);
});

// POST /payments/verify — confirm an order after the gateway redirect.
export const verifyPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyTopUpOrder({
    userId: req.user.id,
    orderId: req.body.orderId,
  });
  return new ApiResponse(200, result, "Payment verified").send(res);
});

// GET /payments/status/:orderId — local status lookup (no gateway round-trip).
export const getPaymentStatus = asyncHandler(async (req, res) => {
  const result = await paymentService.getOrderStatus({
    userId: req.user.id,
    orderId: req.params.orderId,
  });
  return new ApiResponse(200, result, "Payment status").send(res);
});

// POST /payments/webhook (and /callback) — public, authenticated by HMAC. We
// verify the signature over the RAW body (captured in app.js) before parsing,
// then always answer 200 quickly so the gateway stops retrying.
export const webhookHandler = asyncHandler(async (req, res) => {
  const raw = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");
  const signature = req.headers["x-jetpe-signature"] || req.headers["x-signature"];

  if (!verifyJetpeSignature(raw, signature)) {
    return res.status(401).json({ ok: false, message: "Invalid signature" });
  }

  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ ok: false, message: "Invalid JSON" });
  }

  await paymentService.handleWebhook(payload);
  return res.status(200).json({ ok: true });
});
