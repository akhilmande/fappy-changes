import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import { getGift } from "../config/gifts.js";
import * as walletService from "./wallet.service.js";

// Live-stream gifting. A viewer spends wallet points to send a creator a gift
// during a live broadcast; the full value moves viewer → creator (no platform
// cut). The debit, the credit, both ledger rows, and the gift record all happen
// in ONE transaction so points are never lost or minted and a gift can't be
// recorded without its money actually moving.
//
// The `updateMany ... where balance >= value` is the concurrency/overspend
// guard (same pattern as call billing): it's a single conditional UPDATE, so
// two simultaneous gifts can never drive a wallet negative — the loser matches
// 0 rows and we reject with "insufficient balance".
export const sendStreamGift = async ({ senderId, callId, giftKey, clientId }) => {
  const gift = getGift(giftKey);
  if (!gift) throw new ApiError(400, "Unknown gift");

  const call = await prisma.call.findUnique({
    where: { id: callId },
    select: { id: true, callerId: true, callType: true, status: true },
  });
  if (!call) throw new ApiError(404, "Stream not found");
  if (call.callType !== "LIVESTREAM") throw new ApiError(400, "Gifts can only be sent on livestreams");
  if (call.status !== "LIVE") throw new ApiError(409, "This stream is not live");

  const creatorId = call.callerId; // host of the livestream
  if (creatorId === senderId) throw new ApiError(400, "You can't send a gift to yourself");

  // Reconstruct the return shape for an already-recorded gift (idempotent
  // replay) without moving any points again. Balances are read fresh so the
  // re-sent wallet:update is still accurate.
  const buildReplay = async (existing) => {
    const [senderWallet, creatorWallet] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: senderId }, select: { balance: true } }),
      prisma.wallet.findUnique({ where: { userId: creatorId }, select: { balance: true } }),
    ]);
    return {
      gift,
      record: { id: existing.id, createdAt: existing.createdAt },
      creatorId,
      senderBalance: senderWallet?.balance ?? 0,
      creatorBalance: creatorWallet?.balance ?? 0,
      replayed: true,
    };
  };

  // Idempotency: a retried socket emit (dropped ack, reconnect) carries the same
  // clientId. If this exact gift was already charged, return it instead of
  // debiting the viewer a second time.
  if (clientId) {
    const existing = await prisma.streamGift.findUnique({
      where: { senderId_clientId: { senderId, clientId } },
      select: { id: true, createdAt: true },
    });
    if (existing) return buildReplay(existing);
  }

  // Ensure both wallets exist before the transaction (upsert is race-safe).
  await walletService.getOrCreateWallet(senderId);
  await walletService.getOrCreateWallet(creatorId);

  try {
    return await prisma.$transaction(async (tx) => {
    // Debit the viewer — conditional on having enough points.
    const debited = await tx.wallet.updateMany({
      where: { userId: senderId, balance: { gte: gift.value } },
      data: { balance: { decrement: gift.value } },
    });
    if (debited.count === 0) {
      throw new ApiError(402, "Insufficient balance to send this gift");
    }

    const senderWallet = await tx.wallet.findUnique({ where: { userId: senderId } });
    await tx.walletTransaction.create({
      data: {
        walletId: senderWallet.id,
        type: "GIFT_SENT",
        amount: -gift.value,
        balanceAfter: senderWallet.balance,
        callId,
        note: `Gift sent: ${gift.label}`,
      },
    });

    // Credit the creator.
    const creatorWallet = await tx.wallet.update({
      where: { userId: creatorId },
      data: { balance: { increment: gift.value } },
    });
    await tx.walletTransaction.create({
      data: {
        walletId: creatorWallet.id,
        type: "GIFT_RECEIVED",
        amount: gift.value,
        balanceAfter: creatorWallet.balance,
        callId,
        note: `Gift received: ${gift.label}`,
      },
    });

    // Durable gift record for history/analytics. The clientId is stored so a
    // duplicate emit collides on the @@unique([senderId, clientId]) constraint.
    const record = await tx.streamGift.create({
      data: {
        callId,
        senderId,
        creatorId,
        giftKey: gift.key,
        value: gift.value,
        clientId: clientId || null,
      },
      select: { id: true, createdAt: true },
    });

    return {
      gift,
      record,
      creatorId,
      senderBalance: senderWallet.balance,
      creatorBalance: creatorWallet.balance,
    };
  });
  } catch (err) {
    // Lost a race with a concurrent identical emit: the unique constraint fired
    // and the transaction rolled the charge back. Return the winner's record so
    // the caller still sees success (idempotent), not a spurious error.
    if (clientId && err?.code === "P2002") {
      const existing = await prisma.streamGift.findUnique({
        where: { senderId_clientId: { senderId, clientId } },
        select: { id: true, createdAt: true },
      });
      if (existing) return buildReplay(existing);
    }
    throw err;
  }
};
