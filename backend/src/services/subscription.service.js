import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import storage from "../utils/storage/s3.storage.js";
import { createJetpeOrder } from "./jetpe.service.js";
import { SUBSCRIPTION_PLANS, getPlan, DEFAULT_PLAN_KEY } from "../config/subscription.config.js";
import { getSettings } from "./settings.service.js";
import * as registry from "../sockets/registry.js";
import { getIO } from "../sockets/index.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Safe socket emission helper (safe when socket.io is not initialised in unit tests)
const emitToUser = (userId, event, payload) => {
  if (!userId) return;
  try {
    const io = getIO();
    if (!io) return;
    registry.getSocketsForUser(userId).forEach((sid) => io.to(sid).emit(event, payload));
  } catch {
    // Sockets may not be initialized in test scripts
  }
};

// A subscription grants access iff it's ACTIVE or CANCELLED (grace period until period end)
// *and* its paid-for period hasn't lapsed.
const isCurrent = (sub) =>
  !!sub && sub.status !== "EXPIRED" && new Date(sub.currentPeriodEnd) > new Date();

// Shape a subscription row for API responses
const toPublic = async (sub) => {
  if (!sub) {
    return {
      isActive: false,
      status: "NONE",
      planKey: null,
      currentPeriodEnd: null,
      creatorId: null,
      creator: null,
    };
  }

  let creatorData = null;
  if (sub.creator) {
    creatorData = {
      id: sub.creator.id,
      name: sub.creator.name,
      avatarUrl: sub.creator.avatarUrl
        ? await storage.resolvePictureRef(sub.creator.avatarUrl)
        : null,
    };
  }

  return {
    id: sub.id,
    isActive: isCurrent(sub),
    status: sub.status,
    planKey: sub.planKey,
    currentPeriodEnd: sub.currentPeriodEnd,
    startedAt: sub.startedAt,
    cancelledAt: sub.cancelledAt,
    creatorId: sub.creatorId,
    creator: creatorData,
  };
};

export const listPlans = () => SUBSCRIPTION_PLANS;

// Check or fetch subscription status for a fan.
// If creatorId is provided, looks up that specific creator's subscription.
// If omitted, looks up the latest active subscription.
export const getSubscription = async (userId, creatorId = null) => {
  const where = creatorId
    ? { userId_creatorId: { userId, creatorId } }
    : { userId };

  let sub = null;
  if (creatorId) {
    sub = await prisma.subscription.findUnique({
      where,
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
  } else {
    sub = await prisma.subscription.findFirst({
      where,
      orderBy: [{ status: "asc" }, { currentPeriodEnd: "desc" }],
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
  }

  if (sub && sub.status !== "EXPIRED" && new Date(sub.currentPeriodEnd) <= new Date()) {
    prisma.subscription
      .update({ where: { id: sub.id }, data: { status: "EXPIRED" } })
      .catch(() => {});
    return toPublic({ ...sub, status: "EXPIRED" });
  }

  return toPublic(sub);
};

// List all subscriptions for a fan with creator profile information
export const listMySubscriptions = async (userId) => {
  const now = new Date();
  const subs = await prisma.subscription.findMany({
    where: { userId },
    include: {
      creator: { select: { id: true, name: true, avatarUrl: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  // Lazily flag expired ones
  const formatted = await Promise.all(
    subs.map(async (sub) => {
      if (sub.status !== "EXPIRED" && new Date(sub.currentPeriodEnd) <= now) {
        prisma.subscription
          .update({ where: { id: sub.id }, data: { status: "EXPIRED" } })
          .catch(() => {});
        return toPublic({ ...sub, status: "EXPIRED" });
      }
      return toPublic(sub);
    })
  );

  return formatted;
};

// Fast boolean for gating access to a specific creator's content.
// If creatorId is provided, verifies active subscription to THAT creator.
// If creatorId is omitted, verifies if user holds ANY active subscription.
export const isSubscribed = async (userId, creatorId = null) => {
  if (!userId) return false;

  if (creatorId) {
    const sub = await prisma.subscription.findUnique({
      where: { userId_creatorId: { userId, creatorId } },
      select: { status: true, currentPeriodEnd: true },
    });
    return isCurrent(sub);
  }

  const activeSub = await prisma.subscription.findFirst({
    where: {
      userId,
      status: { in: ["ACTIVE", "CANCELLED"] },
      currentPeriodEnd: { gt: new Date() },
    },
    select: { id: true },
  });
  return !!activeSub;
};

// Returns Set of creatorIds that the user is actively subscribed to.
// Used for high-efficiency feed querying without N+1 queries.
export const activeSubscribedCreatorIds = async (userId) => {
  if (!userId) return new Set();

  const activeSubs = await prisma.subscription.findMany({
    where: {
      userId,
      status: { in: ["ACTIVE", "CANCELLED"] },
      currentPeriodEnd: { gt: new Date() },
      creatorId: { not: null },
    },
    select: { creatorId: true },
  });

  return new Set(activeSubs.map((s) => s.creatorId).filter(Boolean));
};

// Build an order with purpose=SUBSCRIPTION and an associated creatorId.
export const createSubscriptionOrder = async ({
  userId,
  creatorId = null,
  planKey,
  mobile,
  redirectUrl,
}) => {
  let targetCreator = null;
  if (creatorId) {
    if (creatorId === userId) {
      throw new ApiError(400, "You cannot subscribe to yourself");
    }

    targetCreator = await prisma.user.findFirst({
      where: { id: creatorId, status: "ACTIVE" },
      select: { id: true, name: true, role: true },
    });

    if (!targetCreator) {
      throw new ApiError(404, "Creator not found or account is not active");
    }
  }

  const plan = getPlan(planKey || DEFAULT_PLAN_KEY);
  if (!plan) throw new ApiError(400, "Unknown subscription plan");

  const amount = Number(plan.price.toFixed(2));
  if (!(amount > 0)) throw new ApiError(500, "Subscription plan is misconfigured");

  const orderId = `sub_${Date.now()}_${userId.replace(/-/g, "").slice(0, 12)}`;

  // Persist order BEFORE calling the gateway
  const order = await prisma.paymentOrder.create({
    data: {
      userId,
      creatorId: targetCreator ? targetCreator.id : null,
      points: 0,
      amount,
      status: "PENDING",
      gateway: "jetpe",
      gatewayOrderId: orderId,
      purpose: "SUBSCRIPTION",
      planKey: plan.key,
      periodDays: plan.periodDays,
      note: targetCreator
        ? `Subscription: ${targetCreator.name} (${plan.label})`
        : `Subscription: ${plan.label}`,
    },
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
  //   throw new ApiError(400, data?.message || "Failed to create subscription order");
  // }
  //
  // return {
  //   paymentUrl: data.result.payment_url,
  //   orderId,
  //   creatorId: targetCreator ? targetCreator.id : null,
  //   creatorName: targetCreator ? targetCreator.name : null,
  //   planKey: plan.key,
  //   planLabel: plan.label,
  //   amount,
  //   periodDays: plan.periodDays,
  // };

  await prisma.paymentOrder.update({
    where: { id: order.id },
    data: { status: "FAILED", note: "Payment gateway temporarily disabled" },
  });
  throw new ApiError(503, "Payment gateway is temporarily disabled");
};

// Activate or extend a user's subscription inside an existing database transaction.
// When creatorId is set:
// 1. Creates/extends the specific creator subscription.
// 2. Credits creator's wallet with (gross - platformFee).
// 3. Creates auditable SUBSCRIPTION_EARNING transaction.
export const activateSubscriptionTx = async (tx, order) => {
  const now = new Date();
  const periodDays = order.periodDays ?? 30;
  const planKey = order.planKey ?? DEFAULT_PLAN_KEY;
  const creatorId = order.creatorId || null;

  // 1. Calculate new period end date
  let existing = null;
  if (creatorId) {
    existing = await tx.subscription.findUnique({
      where: { userId_creatorId: { userId: order.userId, creatorId } },
    });
  } else {
    existing = await tx.subscription.findFirst({
      where: { userId: order.userId, creatorId: null },
    });
  }

  const base =
    existing && new Date(existing.currentPeriodEnd) > now
      ? new Date(existing.currentPeriodEnd)
      : now;
  const currentPeriodEnd = new Date(base.getTime() + periodDays * MS_PER_DAY);

  // 2. Upsert subscription record
  let subscription;
  if (creatorId) {
    subscription = await tx.subscription.upsert({
      where: { userId_creatorId: { userId: order.userId, creatorId } },
      update: { status: "ACTIVE", planKey, currentPeriodEnd, cancelledAt: null },
      create: {
        userId: order.userId,
        creatorId,
        status: "ACTIVE",
        planKey,
        currentPeriodEnd,
        startedAt: now,
      },
      include: { creator: { select: { id: true, name: true, avatarUrl: true } } },
    });
  } else {
    subscription = await tx.subscription.upsert({
      where: { userId_creatorId: { userId: order.userId, creatorId: null } },
      update: { status: "ACTIVE", planKey, currentPeriodEnd, cancelledAt: null },
      create: {
        userId: order.userId,
        creatorId: null,
        status: "ACTIVE",
        planKey,
        currentPeriodEnd,
        startedAt: now,
      },
    });
  }

  // 3. Credit Creator Earnings if a specific creator is attached
  let creatorShare = 0;
  let fee = 0;
  let feePercent = 0;
  let creatorWalletBalance = null;

  if (creatorId) {
    const settings = await getSettings();
    feePercent = Number(settings.platformFeePercent ?? 20);
    const amount = Number(order.amount);
    fee = Math.round((amount * feePercent) / 100);
    creatorShare = Math.max(0, amount - fee);

    // Ensure creator wallet exists
    let creatorWallet = await tx.wallet.findUnique({ where: { userId: creatorId } });
    if (!creatorWallet) {
      creatorWallet = await tx.wallet.create({
        data: { userId: creatorId, balance: 0 },
      });
    }

    // Increment creator wallet balance
    const updatedWallet = await tx.wallet.update({
      where: { userId: creatorId },
      data: { balance: { increment: creatorShare } },
    });
    creatorWalletBalance = updatedWallet.balance;

    // Fetch fan name for ledger audit note
    const fan = await tx.user.findUnique({
      where: { id: order.userId },
      select: { name: true },
    });
    const fanName = fan?.name || "Fan";

    // Write transaction ledger entry
    const ledger = await tx.walletTransaction.create({
      data: {
        walletId: updatedWallet.id,
        type: "SUBSCRIPTION_EARNING",
        amount: creatorShare,
        balanceAfter: updatedWallet.balance,
        note: `Subscription earning from ${fanName} — gross ₹${amount}, platform fee ₹${fee} @ ${feePercent}%`,
      },
    });

    await tx.paymentOrder.update({
      where: { id: order.id },
      data: { walletTxnId: ledger.id },
    });
  }

  return {
    subscription,
    creatorShare,
    fee,
    feePercent,
    creatorId,
    creatorWalletBalance,
  };
};

// Dispatch post-settlement real-time notifications via WebSockets
export const notifySubscriptionSettled = ({
  fanId,
  creatorId,
  subscription,
  creatorShare,
  creatorWalletBalance,
}) => {
  // 1. Notify Fan
  emitToUser(fanId, "subscription:activated", {
    subscriptionId: subscription.id,
    creatorId,
    currentPeriodEnd: subscription.currentPeriodEnd,
    planKey: subscription.planKey,
  });

  // 2. Notify Creator
  if (creatorId) {
    emitToUser(creatorId, "subscription:new_subscriber", {
      subscriptionId: subscription.id,
      fanId,
      earnings: creatorShare,
    });

    if (creatorWalletBalance !== null) {
      emitToUser(creatorId, "wallet:update", { balance: creatorWalletBalance });
    }
  }
};

// Cancel subscription: preserves access until currentPeriodEnd without renewal
export const cancelSubscription = async (userId, { creatorId = null, subscriptionId = null } = {}) => {
  let sub = null;
  if (subscriptionId) {
    sub = await prisma.subscription.findFirst({
      where: { id: subscriptionId, userId },
      include: { creator: { select: { id: true, name: true, avatarUrl: true } } },
    });
  } else if (creatorId) {
    sub = await prisma.subscription.findUnique({
      where: { userId_creatorId: { userId, creatorId } },
      include: { creator: { select: { id: true, name: true, avatarUrl: true } } },
    });
  } else {
    sub = await prisma.subscription.findFirst({
      where: { userId, status: { in: ["ACTIVE"] } },
      orderBy: { currentPeriodEnd: "desc" },
      include: { creator: { select: { id: true, name: true, avatarUrl: true } } },
    });
  }

  if (!sub || !isCurrent(sub)) {
    throw new ApiError(400, "No active subscription found to cancel");
  }

  const updated = await prisma.subscription.update({
    where: { id: sub.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
    include: { creator: { select: { id: true, name: true, avatarUrl: true } } },
  });

  return toPublic(updated);
};
