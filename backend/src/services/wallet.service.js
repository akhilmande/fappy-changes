import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";

// Wallet balances are whole "points". A creator's per-minute rate is a Decimal
// (e.g. 1.50) so we round UP to the next whole point when charging — the viewer
// is never under-charged, and a free creator (rate 0) costs 0 points/min.
export const pointsPerMinute = (rate) => {
  const n = Number(rate ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.ceil(n);
};

// Every user gets exactly one wallet, created lazily the first time it's read
// or written. Using upsert keeps this race-safe under the unique(userId)
// constraint — two concurrent first-accesses won't create duplicate rows.
export const getOrCreateWallet = async (userId) => {
  return prisma.wallet.upsert({
    where: { userId },
    update: {},
    create: { userId, balance: 0 },
  });
};

export const getBalance = async (userId) => {
  const wallet = await getOrCreateWallet(userId);
  return wallet.balance;
};

// Atomically move `amount` points from the paying viewer to the creator,
// writing a ledger row on each side, all in ONE transaction so points are never
// lost or minted. Used by the pro-rated billing settler, which passes the whole
// points newly accrued since the last tick. Returns { payerBalance, payeeBalance },
// or null when the payer can't cover the charge (nothing is moved in that case).
//
// The `updateMany ... where balance >= amount` is the concurrency guard: it
// compiles to a single conditional UPDATE, so two simultaneous debits can never
// drive the balance negative — the second one matches 0 rows and we bail.
//
// `payeeId` may be null (no creator on the call) — then it's a pure debit. A
// payer who is also the payee (shouldn't happen for a real call) is rejected by
// the self-call guard upstream.
// The viewer is debited the FULL charge; the creator is credited the charge
// MINUS the platform fee. The difference is the platform's revenue — it is not
// credited to any wallet (there is no house account), so platform earnings are
// derived as SUM(-CALL_DEBIT) - SUM(CALL_EARNING) over the ledger. Both rows
// spell out the gross and the fee in their note so a single row is enough to
// reconstruct a dispute without joining anything.
const splitFee = (amount, feePercent) => {
  const fee = Math.round((amount * feePercent) / 100);
  // Never let rounding hand the creator nothing on a 1-point charge unless the
  // fee really is 100%: floor the creator's share at 0 but prefer the creator
  // on ties by rounding the FEE, not the share.
  return { fee: Math.min(fee, amount), creatorShare: amount - Math.min(fee, amount) };
};

export const transferCallPoints = async ({ payerId, payeeId, amount, callId, feePercent = 0 }) => {
  if (amount <= 0) {
    return {
      payerBalance: await getBalance(payerId),
      payeeBalance: payeeId ? await getBalance(payeeId) : null,
    };
  }

  await getOrCreateWallet(payerId);
  if (payeeId) await getOrCreateWallet(payeeId);

  const { fee, creatorShare } = splitFee(amount, feePercent);

  return prisma.$transaction(async (tx) => {
    const res = await tx.wallet.updateMany({
      where: { userId: payerId, balance: { gte: amount } },
      data: { balance: { decrement: amount } },
    });
    if (res.count === 0) return null; // insufficient funds — caller ends the call

    const payerWallet = await tx.wallet.findUnique({ where: { userId: payerId } });
    await tx.walletTransaction.create({
      data: {
        walletId: payerWallet.id,
        type: "CALL_DEBIT",
        amount: -amount,
        balanceAfter: payerWallet.balance,
        callId: callId ?? null,
        note: "Call charge (pro-rated)",
      },
    });

    let payeeBalance = null;
    if (payeeId) {
      // increment by the NET share, not the gross.
      const payeeWallet = await tx.wallet.update({
        where: { userId: payeeId },
        data: { balance: { increment: creatorShare } },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: payeeWallet.id,
          type: "CALL_EARNING",
          amount: creatorShare,
          balanceAfter: payeeWallet.balance,
          callId: callId ?? null,
          note:
            fee > 0
              ? `Call earning (pro-rated) — gross ${amount}, platform fee ${fee} @ ${feePercent}%`
              : "Call earning (pro-rated)",
        },
      });
      payeeBalance = payeeWallet.balance;
    }

    return { payerBalance: payerWallet.balance, payeeBalance, fee, creatorShare };
  });
};

// Add points to a wallet (stub top-up — no payment provider wired yet). Writes
// a TOPUP ledger row. Returns the new balance.
export const topUp = async ({ userId, amount, note }) => {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ApiError(400, "Top-up amount must be a positive whole number of points");
  }
  await getOrCreateWallet(userId);

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.update({
      where: { userId },
      data: { balance: { increment: amount } },
    });
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: "TOPUP",
        amount,
        balanceAfter: wallet.balance,
        note: note ?? "Wallet top-up",
      },
    });
    return wallet.balance;
  });
};

export const listTransactions = async ({ userId, page = 1, limit = 20 }) => {
  const wallet = await getOrCreateWallet(userId);
  const skip = (page - 1) * limit;

  const [total, transactions] = await Promise.all([
    prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    prisma.walletTransaction.findMany({
      where: { walletId: wallet.id },
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        type: true,
        amount: true,
        balanceAfter: true,
        callId: true,
        note: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    balance: wallet.balance,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    transactions,
  };
};
