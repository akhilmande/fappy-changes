import crypto from "crypto";

// Thin client for the Jetpe UPI gateway. Ported from the ClassicExchange
// project; axios was swapped for the built-in fetch (Node 18+) so we don't add
// a backend dependency. All config comes from env vars:
//   JETPE_USER_TOKEN     — merchant token (required to go live)
//   JETPE_WEBHOOK_SECRET — HMAC secret for verifying webhook pushes
//   JETPE_API_BASE       — API base, defaults to the public Jetpe endpoint
const getConfig = () => ({
  token: process.env.JETPE_USER_TOKEN || "",
  webhookSecret: process.env.JETPE_WEBHOOK_SECRET || "",
  apiBase: (process.env.JETPE_API_BASE || "https://jetpe.store/api").replace(/\/$/, ""),
});

// Jetpe speaks application/x-www-form-urlencoded, not JSON. This helper posts a
// form body and normalises non-2xx responses into a thrown Error carrying the
// gateway's status + parsed body so callers can branch on it.
const postForm = async (path, fields) => {
  const { apiBase } = getConfig();
  let res;
  try {
    res = await fetch(`${apiBase}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    const detail = err?.cause?.code || err?.cause?.message;
    throw new Error(detail ? `${err.message} (${detail})` : err.message);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Jetpe ${path} failed (${res.status})`);
    err.status = res.status;
    err.body = data;
    throw err;
  }
  return data;
};

export const createJetpeOrder = async ({ amount, mobile, orderId, redirectUrl }) => {
  const { token } = getConfig();
  if (!token) throw new Error("Jetpe token not configured");

  return postForm("/create-order", {
    customer_mobile: mobile,
    user_token: token,
    amount: String(amount),
    order_id: orderId,
    redirect_url: redirectUrl,
    remark1: "wallet_topup",
    remark2: "creator_platform",
  });
};

export const checkJetpeOrderStatus = async (orderId) => {
  const { token } = getConfig();
  if (!token) throw new Error("Jetpe token not configured");

  return postForm("/check-order-status", { user_token: token, order_id: orderId });
};

// Placeholder HMAC-SHA256 verification over the raw request body. Jetpe has not
// published their exact signing scheme; swap this one function when they do.
// Returns false (reject) when no secret is configured or no signature is sent.
export const verifyJetpeSignature = (rawBody, headerSignature) => {
  const { webhookSecret } = getConfig();
  if (!webhookSecret || !headerSignature) return false;

  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(headerSignature), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};
