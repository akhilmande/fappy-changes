import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import * as walletService from "../services/wallet.service.js";

// GET /wallet — current user's balance (wallet is created lazily if missing).
export const getWallet = asyncHandler(async (req, res) => {
  const balance = await walletService.getBalance(req.user.id);
  return new ApiResponse(200, { balance }, "Wallet fetched").send(res);
});

// POST /wallet/topup — stub top-up. Adds points directly with no real payment.
// Swap the body of walletService.topUp for a Stripe-backed flow later.
export const topUp = asyncHandler(async (req, res) => {
  const balance = await walletService.topUp({
    userId: req.user.id,
    amount: req.body.amount,
  });
  return new ApiResponse(200, { balance }, "Wallet topped up").send(res);
});

// GET /wallet/transactions — paginated ledger.
export const getTransactions = asyncHandler(async (req, res) => {
  const data = await walletService.listTransactions({
    userId: req.user.id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return new ApiResponse(200, data, "Wallet transactions fetched").send(res);
});
