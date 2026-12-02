import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import { getOrCreateWallet } from "./wallet.service.js";
import { activateSubscriptionTx, notifySubscriptionSettled } from "./subscription.service.js";
import { createJetpeOrder, checkJetpeOrderStatus } from "./jetpe.service.js";

// --- Configuration knobs (env, with safe defaults) -------------------------
// 1 point costs CURRENCY_PER_POINT units of real money. Default 1 → 1 pt = ₹1.
const currencyPerPoint = () => {
  const n = Number(process.env.CURRENCY_PER_POINT ?? 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const minPoints = () => {
  const n = Number(process.env.PAYMENT_MIN_POINTS ?? 1);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
};
const maxPoints = () => {
  const n = Number(process.env.PAYMENT_MAX_POINTS ?? 100000);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 100000;
};

// Gateway status strings we treat as terminal. Jetpe is inconsistent across
// endpoints, so we normalise to upper-case and match a set.
const SUCCESS_STATES = ["SUCCESS", "SUCCESSFUL", "SETTLED", "COMPLETED", "PAID"];
const FAILURE_STATES = ["FAILED", "FAILURE", "EXPIRED", "CANCELLED", "CANCELED"];

const normaliseStatus = (raw) => String(raw ?? "").toUpperCase();

// Idempotently settle a successful order. Safe to call from both the /verify
// poll and the webhook — the conditional PENDING → SUCCESS update is the guard,
// so only the first caller applies the effect. Branches on `purpose`:
//   TOPUP        → credit wallet points   → { credited, purpose, balance }
//   SUBSCRIPTION → activate/extend the sub → { credited, purpose, subscription }
// (`credited` reads "was applied by this call"; false means another path won.)
const settleOrder = async (order, { gatewayPaymentId, rawPayload, note } = {}) => {
  const isSubscription = order.purpose === "SUBSCRIPTION";
  if (!isSubscription) {
    await getOrCreateWallet(order.userId); // ensure the row exists before the txn
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const moved = await tx.paymentOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: {
        status: "SUCCESS",
        gatewayPaymentId: gatewayPaymentId ?? order.gatewayPaymentId,
        gatewayRawPayload: rawPayload ?? undefined,
      },
    });
    if (moved.count === 0) {
      // Lost the race (already settled by the other path) — do not re-apply.
      if (isSubscription) {
        const sub = order.creatorId
          ? await tx.subscription.findUnique({
              where: { userId_creatorId: { userId: order.userId, creatorId: order.creatorId } },
            })
          : await tx.subscription.findFirst({ where: { userId: order.userId } });
        return { credited: false, purpose: order.purpose, subscription: sub ?? null };
      }
      const current = await tx.wallet.findUnique({ where: { userId: order.userId } });
      return { credited: false, purpose: order.purpose, balance: current?.balance ?? null };
    }

    if (isSubscription) {
      const subResult = await activateSubscriptionTx(tx, order);
      return {
        credited: true,
        purpose: order.purpose,
        subscription: subResult.subscription,
        creatorShare: subResult.creatorShare,
        fee: subResult.fee,
        creatorId: subResult.creatorId,
        creatorWalletBalance: subResult.creatorWalletBalance,
      };
    }

    const wallet = await tx.wallet.update({
      where: { userId: order.userId },
      data: { balance: { increment: order.points } },
    });
    const ledger = await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: "TOPUP",
        amount: order.points,
        balanceAfter: wallet.balance,
        note: note ?? "Wallet top-up (Jetpe)",
      },
    });
    await tx.paymentOrder.update({
      where: { id: order.id },
      data: { walletTxnId: ledger.id },
    });

    return { credited: true, purpose: order.purpose, balance: wallet.balance };
  });

  // If this invocation newly credited a subscription, dispatch real-time events outside the DB transaction
  if (isSubscription && txResult.credited && txResult.subscription) {
    try {
      notifySubscriptionSettled({
        fanId: order.userId,
        creatorId: txResult.creatorId,
        subscription: txResult.subscription,
        creatorShare: txResult.creatorShare,
        creatorWalletBalance: txResult.creatorWalletBalance,
      });
    } catch (err) {
      console.warn("[payment] notification dispatch error:", err.message);
    }
  }

  return txResult;
};

// POST /payments/create — build a Jetpe order and return the hosted pay URL.
export const createTopUpOrder = async ({ userId, points, mobile, redirectUrl }) => {
  if (!Number.isInteger(points) || points < minPoints() || points > maxPoints()) {
    throw new ApiError(
      400,
      `Points must be a whole number between ${minPoints()} and ${maxPoints()}`,
    );
  }

  // Real money to charge. Keep 2dp so the gateway and our ledger agree exactly.
  const amount = Number((points * currencyPerPoint()).toFixed(2));
  const orderId = `cp_${Date.now()}_${userId.replace(/-/g, "").slice(0, 12)}`;

  // Persist BEFORE calling the gateway so a crash after the gateway responds is
  // still reconcilable from our side.
  const order = await prisma.paymentOrder.create({
    data: { userId, points, amount, status: "PENDING", gateway: "jetpe", gatewayOrderId: orderId },
  });

  // TEMP: Jetpe payment gateway commented out for now
  // let data;
  // try {
  //   data = await createJetpeOrder({ amount, mobile, orderId, redirectUrl });
  // } catch (err) {
  //   await prisma.paymentOrder.update({
  //     where: { id: order.id },
  //     data: { status: "FAILED", note: `Jetpe error: ${err.message}`.slice(0, 200) },
  //   });
  //   if (/token not configured/i.test(err.message || "")) {
  //     throw new ApiError(500, "Payment gateway not configured");
  //   }
  //   throw new ApiError(502, err.body?.message || err.message || "Payment gateway unreachable");
  // }
  //
  // if (!data?.status || !data?.result?.payment_url) {
  //   await prisma.paymentOrder.update({
  //     where: { id: order.id },
  //     data: { status: "FAILED", note: (data?.message || "Gateway refused order").slice(0, 200) },
  //   });
  //   throw new ApiError(400, data?.message || "Failed to create payment order");
  // }
  //
  // return { paymentUrl: data.result.payment_url, orderId, points, amount };

  await prisma.paymentOrder.update({
    where: { id: order.id },
    data: { status: "FAILED", note: "Payment gateway temporarily disabled" },
  });
  throw new ApiError(503, "Payment gateway is temporarily disabled");
};

// POST /payments/verify — called by the frontend after the gateway redirect.
// Re-checks status with Jetpe and credits on success. Never trusts the client.
export const verifyTopUpOrder = async ({ userId, orderId }) => {
  const order = await prisma.paymentOrder.findFirst({ where: { gatewayOrderId: orderId, userId } });
  if (!order) throw new ApiError(404, "Order not found");

  // Already terminal — return current state without re-calling the gateway.
  if (order.status === "SUCCESS") {
    return {
      status: "SUCCESS",
      credited: false,
      purpose: order.purpose,
      points: order.points,
      planKey: order.planKey,
    };
  }
  if (order.status === "FAILED") {
    return { status: "FAILED", credited: false, purpose: order.purpose };
  }

  // TEMP: Jetpe payment gateway commented out for now
  // let data;
  // try {
  //   data = await checkJetpeOrderStatus(orderId);
  // } catch {
  //   throw new ApiError(502, "Payment gateway unreachable");
  // }
  throw new ApiError(503, "Payment gateway is temporarily disabled");

  // Jetpe envelope: { status: true|false, message?, result? }
  if (data.status === false || data.status === "ERROR") {
    return { status: "PENDING", message: data.message || "Order lookup failed" };
  }

  const result = data.result || data.data || {};

  // Re-verify the amount against what the gateway reports.
  const gatewayAmount = Number(result.amount);
  if (gatewayAmount && Math.abs(gatewayAmount - Number(order.amount)) > 0.01) {
    await prisma.paymentOrder.update({
      where: { id: order.id },
      data: { status: "FAILED", note: `Amount mismatch: expected ${order.amount}, got ${gatewayAmount}` },
    });
    return { status: "FAILED", message: "Amount mismatch" };
  }

  const raw = normaliseStatus(result.status || result.txnStatus || result.payment_status);
  const paymentId = result.txnId || result.txn_id || result.utr || null;

  if (SUCCESS_STATES.includes(raw)) {
    const settled = await settleOrder(order, {
      gatewayPaymentId: paymentId,
      rawPayload: result,
      note: order.purpose === "SUBSCRIPTION" ? "Subscription (Jetpe)" : "Wallet top-up (Jetpe)",
    });
    return {
      status: "SUCCESS",
      purpose: order.purpose,
      credited: settled.credited,
      balance: settled.balance,
      points: order.points,
      planKey: order.planKey,
      currentPeriodEnd: settled.subscription?.currentPeriodEnd,
    };
  }

  if (FAILURE_STATES.includes(raw)) {
    await prisma.paymentOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "FAILED", note: `Jetpe ${raw}` },
    });
    return { status: "FAILED", purpose: order.purpose };
  }

  return { status: "PENDING", purpose: order.purpose };
};

// GET /payments/status/:orderId — lightweight local lookup (no gateway call).
export const getOrderStatus = async ({ userId, orderId }) => {
  const order = await prisma.paymentOrder.findFirst({
    where: { gatewayOrderId: orderId, userId },
    select: { gatewayOrderId: true, status: true, points: true, amount: true, createdAt: true },
  });
  if (!order) throw new ApiError(404, "Order not found");
  return {
    orderId: order.gatewayOrderId,
    status: order.status,
    points: order.points,
    amount: order.amount,
    createdAt: order.createdAt,
  };
};

// Server-to-server webhook push from Jetpe. Signature is verified in the
// controller before this runs. Idempotent via creditOrder's conditional update.
export const handleWebhook = async (payload) => {
  const orderId = payload?.order_id || payload?.orderId;
  if (!orderId) return { ok: false, reason: "order_id required" };

  const order = await prisma.paymentOrder.findUnique({ where: { gatewayOrderId: orderId } });
  if (!order) return { ok: true, reason: "unknown order" };
  if (order.status !== "PENDING") return { ok: true, reason: "already settled" };

  const raw = normaliseStatus(payload.status || payload.txnStatus || payload.payment_status);
  const paymentId = payload.txnId || payload.txn_id || payload.utr || null;

  if (SUCCESS_STATES.includes(raw)) {
    const gatewayAmount = Number(payload.amount);
    if (gatewayAmount && Math.abs(gatewayAmount - Number(order.amount)) > 0.01) {
      await prisma.paymentOrder.update({
        where: { id: order.id },
        data: { status: "FAILED", note: "Webhook amount mismatch" },
      });
      return { ok: true };
    }
    await settleOrder(order, {
      gatewayPaymentId: paymentId,
      rawPayload: payload,
      note:
        order.purpose === "SUBSCRIPTION"
          ? "Subscription (Jetpe webhook)"
          : "Wallet top-up (Jetpe webhook)",
    });
  } else if (FAILURE_STATES.includes(raw)) {
    await prisma.paymentOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "FAILED", note: `Webhook ${raw}` },
    });
  }

  return { ok: true };
};
