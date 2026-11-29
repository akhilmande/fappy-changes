import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import * as auditService from "./audit.service.js";
import { toPublicUser } from "./user.service.js";

// 1 point costs CURRENCY_PER_POINT units of real money (mirrors
// payment.service.js so payout amounts line up with top-up pricing).
const currencyPerPoint = () => {
  const n = Number(process.env.CURRENCY_PER_POINT ?? 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
};

const paginate = (page, limit) => ({ skip: (page - 1) * limit, take: limit });

// ---------------------------------------------------------------------------
// Dashboard metrics
// ---------------------------------------------------------------------------

// Totals + 30-day daily time-series in one payload. The time-series use raw
// SQL because Prisma's groupBy can't truncate timestamps to days.
export const getDashboardMetrics = async () => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    totalCreators,
    totalViewers,
    suspendedOrBanned,
    callCountsByStatus,
    revenueAgg,
    pointsToppedUp,
    walletBalanceAgg,
    openReports,
    pendingPayouts,
    pendingCreatorApprovals,
    signupSeries,
    revenueSeries,
    callSeries,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: "CREATOR" } }),
    prisma.user.count({ where: { role: "VIEWER" } }),
    prisma.user.count({ where: { status: { in: ["SUSPENDED", "BANNED"] } } }),
    prisma.call.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.paymentOrder.aggregate({
      where: { status: "SUCCESS" },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.paymentOrder.aggregate({
      where: { status: "SUCCESS" },
      _sum: { points: true },
    }),
    prisma.wallet.aggregate({ _sum: { balance: true } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.payout.count({ where: { status: "PENDING" } }),
    prisma.creatorProfile.count({ where: { approvalStatus: "PENDING" } }),
    prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt")::date AS day, COUNT(*)::int AS count
      FROM users WHERE "createdAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt")::date AS day,
             COALESCE(SUM(amount), 0)::float AS revenue,
             COUNT(*)::int AS orders
      FROM payment_orders WHERE status = 'SUCCESS' AND "createdAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw`
      SELECT date_trunc('day', "startedAt")::date AS day, COUNT(*)::int AS count
      FROM calls WHERE "startedAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
  ]);

  const callsByStatus = Object.fromEntries(
    callCountsByStatus.map((row) => [row.status, row._count._all])
  );

  return {
    totals: {
      users: totalUsers,
      creators: totalCreators,
      viewers: totalViewers,
      suspendedOrBanned,
      calls: Object.values(callsByStatus).reduce((a, b) => a + b, 0),
      callsByStatus,
      revenue: Number(revenueAgg._sum.amount ?? 0),
      successfulOrders: revenueAgg._count._all,
      pointsToppedUp: pointsToppedUp._sum.points ?? 0,
      pointsInCirculation: walletBalanceAgg._sum.balance ?? 0,
      openReports,
      pendingPayouts,
      pendingCreatorApprovals,
    },
    series: {
      signups: signupSeries,
      revenue: revenueSeries,
      calls: callSeries,
    },
  };
};

// ---------------------------------------------------------------------------
// User management
// ---------------------------------------------------------------------------

const ADMIN_USER_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  statusReason: true,
  statusChangedAt: true,
  createdAt: true,
};

export const listUsers = async ({ page = 1, limit = 20, search, role, status }) => {
  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      select: { ...ADMIN_USER_FIELDS, wallet: { select: { balance: true } } },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), users };
};

export const getUserDetail = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...ADMIN_USER_FIELDS,
      avatarUrl: true,
      creatorProfile: true,
      viewerProfile: true,
      wallet: { select: { balance: true } },
      _count: {
        select: {
          callsAsCaller: true,
          callsAsCallee: true,
          paymentOrders: true,
        },
      },
    },
  });
  if (!user) throw new ApiError(404, "User not found");
  return toPublicUser(user);
};

// Ban / suspend / reactivate. Admins can't change their own standing or
// another admin's — both would let a compromised admin lock the team out.
export const setUserStatus = async ({ adminId, userId, status, reason }) => {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, status: true, statusReason: true },
  });
  if (!target) throw new ApiError(404, "User not found");
  if (target.id === adminId) throw new ApiError(400, "You cannot change your own status");
  if (target.role === "ADMIN") throw new ApiError(403, "Cannot change another admin's status");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { status, statusReason: reason ?? null, statusChangedAt: new Date() },
      select: ADMIN_USER_FIELDS,
    });
    await auditService.record(
      {
        adminId,
        action: `USER_STATUS_${status}`,
        targetType: "USER",
        targetId: userId,
        before: { status: target.status, statusReason: target.statusReason },
        after: { status, statusReason: reason ?? null },
        reason,
      },
      tx
    );
    return updated;
  });
};

// ---------------------------------------------------------------------------
// Creator management
// ---------------------------------------------------------------------------

export const listCreators = async ({ page = 1, limit = 20, search, approvalStatus, isFeatured }) => {
  const where = {
    ...(approvalStatus ? { approvalStatus } : {}),
    ...(isFeatured !== undefined ? { isFeatured } : {}),
    ...(search
      ? {
          user: {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const [total, creators] = await Promise.all([
    prisma.creatorProfile.count({ where }),
    prisma.creatorProfile.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true, status: true, wallet: { select: { balance: true } } },
        },
      },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), creators };
};

// Patch admin-controlled creator fields (rates, featured flag, approval).
// Snapshots before/after of ONLY the touched fields into the audit row.
export const updateCreator = async ({ adminId, creatorProfileId, updates, reason }) => {
  const existing = await prisma.creatorProfile.findUnique({ where: { id: creatorProfileId } });
  if (!existing) throw new ApiError(404, "Creator profile not found");

  const ALLOWED = [
    "ratePerMinute",
    "audioRatePerMinute",
    "streamRatePerMinute",
    "chatRatePerMinute",
    "isFeatured",
    "approvalStatus",
  ];
  const data = Object.fromEntries(
    Object.entries(updates).filter(([k, v]) => ALLOWED.includes(k) && v !== undefined)
  );
  if (Object.keys(data).length === 0) throw new ApiError(400, "No updatable fields provided");

  const before = Object.fromEntries(Object.keys(data).map((k) => [k, existing[k]]));

  return prisma.$transaction(async (tx) => {
    const updated = await tx.creatorProfile.update({
      where: { id: creatorProfileId },
      data,
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    await auditService.record(
      {
        adminId,
        action: "CREATOR_UPDATE",
        targetType: "CREATOR",
        targetId: creatorProfileId,
        before,
        after: data,
        reason,
      },
      tx
    );
    return updated;
  });
};

// ---------------------------------------------------------------------------
// Call monitoring
// ---------------------------------------------------------------------------

export const listCalls = async ({ page = 1, limit = 20, status, callType, userId, from, to }) => {
  const where = {
    ...(status ? { status } : {}),
    ...(callType ? { callType } : {}),
    ...(userId ? { OR: [{ callerId: userId }, { calleeId: userId }] } : {}),
    ...(from || to
      ? { startedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };

  const [total, calls] = await Promise.all([
    prisma.call.count({ where }),
    prisma.call.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { startedAt: "desc" },
      include: {
        caller: { select: { id: true, name: true, email: true } },
        callee: { select: { id: true, name: true, email: true } },
        _count: { select: { messages: true } },
      },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), calls };
};

export const getCallDetail = async (callId) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    include: {
      caller: { select: { id: true, name: true, email: true } },
      callee: { select: { id: true, name: true, email: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        take: 200,
        include: { sender: { select: { id: true, name: true } } },
      },
    },
  });
  if (!call) throw new ApiError(404, "Call not found");

  // The money the call moved — both the viewer's debits and creator's earnings.
  const transactions = await prisma.walletTransaction.findMany({
    where: { callId },
    orderBy: { createdAt: "asc" },
    include: { wallet: { select: { userId: true } } },
  });

  return { call, transactions };
};

// ---------------------------------------------------------------------------
// Payments & wallets
// ---------------------------------------------------------------------------

export const listPaymentOrders = async ({ page = 1, limit = 20, status, search }) => {
  const where = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          user: {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.paymentOrder.count({ where }),
    prisma.paymentOrder.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), orders };
};

export const listWalletTransactions = async ({ page = 1, limit = 20, type, userId }) => {
  const where = {
    ...(type ? { type } : {}),
    ...(userId ? { wallet: { userId } } : {}),
  };

  const [total, transactions] = await Promise.all([
    prisma.walletTransaction.count({ where }),
    prisma.walletTransaction.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      include: {
        wallet: {
          select: { userId: true, user: { select: { name: true, email: true } } },
        },
      },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), transactions };
};

// Manual wallet credit/debit. `amount` is signed: positive credits, negative
// debits. A debit never drives the balance negative — the conditional
// updateMany is the same concurrency guard billing uses. Audited in-txn.
export const adjustWallet = async ({ adminId, userId, amount, reason }) => {
  if (!Number.isInteger(amount) || amount === 0) {
    throw new ApiError(400, "Adjustment must be a non-zero whole number of points");
  }
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!target) throw new ApiError(404, "User not found");

  // Lazy wallet creation, same as wallet.service.getOrCreateWallet.
  await prisma.wallet.upsert({ where: { userId }, update: {}, create: { userId, balance: 0 } });

  return prisma.$transaction(async (tx) => {
    if (amount < 0) {
      const res = await tx.wallet.updateMany({
        where: { userId, balance: { gte: -amount } },
        data: { balance: { decrement: -amount } },
      });
      if (res.count === 0) throw new ApiError(400, "Insufficient balance for this debit");
    } else {
      await tx.wallet.update({ where: { userId }, data: { balance: { increment: amount } } });
    }

    const wallet = await tx.wallet.findUnique({ where: { userId } });
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: "ADMIN_ADJUSTMENT",
        amount,
        balanceAfter: wallet.balance,
        note: reason,
      },
    });
    await auditService.record(
      {
        adminId,
        action: amount > 0 ? "WALLET_CREDIT" : "WALLET_DEBIT",
        targetType: "WALLET",
        targetId: userId,
        after: { amount, balanceAfter: wallet.balance },
        reason,
      },
      tx
    );
    return { balance: wallet.balance };
  });
};

// ---------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------

export const listPayouts = async ({ page = 1, limit = 20, status }) => {
  const where = status ? { status } : {};

  const [total, payouts] = await Promise.all([
    prisma.payout.count({ where }),
    prisma.payout.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      include: {
        creator: { select: { id: true, name: true, email: true, wallet: { select: { balance: true } } } },
        processedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return { total, page, limit, totalPages: Math.ceil(total / limit), payouts };
};

// Earnings overview per creator — how many points they hold and what that's
// worth, so the admin can decide who to pay out.
export const getCreatorEarnings = async ({ page = 1, limit = 20 }) => {
  const where = { user: { role: "CREATOR" } };
  const [total, wallets] = await Promise.all([
    prisma.wallet.count({ where }),
    prisma.wallet.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { balance: "desc" },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  const rate = currencyPerPoint();
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    currencyPerPoint: rate,
    creators: wallets.map((w) => ({
      userId: w.userId,
      user: w.user,
      points: w.balance,
      amount: Number((w.balance * rate).toFixed(2)),
    })),
  };
};

// Admin records a payout request for a creator. Points are validated against
// the live balance but only debited when the payout is PROCESSED — the actual
// money transfer happens off-platform (bank/UPI), so PENDING is just intent.
export const createPayout = async ({ adminId, creatorUserId, points, note }) => {
  const creator = await prisma.user.findUnique({
    where: { id: creatorUserId },
    select: { id: true, role: true, wallet: { select: { balance: true } } },
  });
  if (!creator) throw new ApiError(404, "Creator not found");
  if (creator.role !== "CREATOR") throw new ApiError(400, "User is not a creator");
  if (!creator.wallet || creator.wallet.balance < points) {
    throw new ApiError(400, "Creator balance is lower than the payout amount");
  }

  const amount = Number((points * currencyPerPoint()).toFixed(2));

  return prisma.$transaction(async (tx) => {
    const payout = await tx.payout.create({
      data: { creatorId: creatorUserId, points, amount, note: note ?? null },
    });
    await auditService.record(
      {
        adminId,
        action: "PAYOUT_CREATE",
        targetType: "PAYOUT",
        targetId: payout.id,
        after: { creatorUserId, points, amount },
        reason: note,
      },
      tx
    );
    return payout;
  });
};

// PROCESSED debits the points (conditional update guards a balance that
// dropped since the request); REJECTED just closes the request. Both audited.
export const settlePayout = async ({ adminId, payoutId, status, note }) => {
  const payout = await prisma.payout.findUnique({ where: { id: payoutId } });
  if (!payout) throw new ApiError(404, "Payout not found");
  if (payout.status !== "PENDING") throw new ApiError(400, `Payout is already ${payout.status}`);

  return prisma.$transaction(async (tx) => {
    if (status === "PROCESSED") {
      const res = await tx.wallet.updateMany({
        where: { userId: payout.creatorId, balance: { gte: payout.points } },
        data: { balance: { decrement: payout.points } },
      });
      if (res.count === 0) {
        throw new ApiError(400, "Creator balance dropped below the payout amount");
      }
      const wallet = await tx.wallet.findUnique({ where: { userId: payout.creatorId } });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "PAYOUT",
          amount: -payout.points,
          balanceAfter: wallet.balance,
          note: note ?? `Payout ${payoutId} processed`,
        },
      });
    }

    const updated = await tx.payout.update({
      where: { id: payoutId },
      data: {
        status,
        processedById: adminId,
        processedAt: new Date(),
        note: note ?? payout.note,
      },
    });
    await auditService.record(
      {
        adminId,
        action: `PAYOUT_${status}`,
        targetType: "PAYOUT",
        targetId: payoutId,
        before: { status: payout.status },
        after: { status },
        reason: note,
      },
      tx
    );
    return updated;
  });
};

// ---------------------------------------------------------------------------
// Moderation
// ---------------------------------------------------------------------------

export const listReports = async ({ page = 1, limit = 20, status }) => {
  const where = status ? { status } : {};

  const [total, reports] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.findMany({
      where,
      ...paginate(page, limit),
      orderBy: { createdAt: "desc" },
      include: {
        reporter: { select: { id: true, name: true, email: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  // Hydrate message bodies for message reports so the moderator sees the
  // content inline without a second request. Deleted messages resolve to null.
  const hydrated = await Promise.all(
    reports.map(async (report) => {
      let target = null;
      if (report.targetType === "CALL_MESSAGE") {
        target = await prisma.callMessage.findUnique({
          where: { id: report.targetId },
          select: { body: true, senderId: true, sender: { select: { name: true } } },
        });
      } else if (report.targetType === "DIRECT_MESSAGE") {
        target = await prisma.directMessage.findUnique({
          where: { id: report.targetId },
          select: { body: true, senderId: true, sender: { select: { name: true } } },
        });
      } else if (report.targetType === "USER") {
        target = await prisma.user.findUnique({
          where: { id: report.targetId },
          select: { id: true, name: true, email: true, status: true },
        });
      }
      return { ...report, target };
    })
  );

  return { total, page, limit, totalPages: Math.ceil(total / limit), reports: hydrated };
};

export const resolveReport = async ({ adminId, reportId, status, resolution }) => {
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) throw new ApiError(404, "Report not found");
  if (report.status !== "OPEN") throw new ApiError(400, `Report is already ${report.status}`);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.report.update({
      where: { id: reportId },
      data: { status, resolution: resolution ?? null, resolvedById: adminId, resolvedAt: new Date() },
    });
    await auditService.record(
      {
        adminId,
        action: `REPORT_${status}`,
        targetType: "REPORT",
        targetId: reportId,
        before: { status: report.status },
        after: { status },
        reason: resolution,
      },
      tx
    );
    return updated;
  });
};

// Hard-delete an offending message (call chat or DM). The body is snapshotted
// into the audit row so the content is still reviewable after deletion.
export const deleteMessage = async ({ adminId, messageType, messageId, reason }) => {
  const model = messageType === "CALL_MESSAGE" ? prisma.callMessage : prisma.directMessage;
  const message = await model.findUnique({ where: { id: messageId } });
  if (!message) throw new ApiError(404, "Message not found");

  return prisma.$transaction(async (tx) => {
    const txModel = messageType === "CALL_MESSAGE" ? tx.callMessage : tx.directMessage;
    await txModel.delete({ where: { id: messageId } });
    await auditService.record(
      {
        adminId,
        action: "MESSAGE_DELETE",
        targetType: messageType,
        targetId: messageId,
        before: { senderId: message.senderId, body: message.body },
        reason,
      },
      tx
    );
    return { deleted: true };
  });
};
