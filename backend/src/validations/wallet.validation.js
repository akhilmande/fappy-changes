import Joi from "joi";

// POST /wallet/topup — stub top-up (no payment provider yet). Amount is a
// positive whole number of points. Capped to keep the stub from minting absurd
// balances during testing.
export const topUpSchema = Joi.object({
  amount: Joi.number().integer().min(1).max(100000).required(),
}).required();

// GET /wallet/transactions — paginated ledger for the current user.
export const walletTransactionsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
}).required();
