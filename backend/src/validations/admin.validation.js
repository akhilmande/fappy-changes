import Joi from "joi";

const page = Joi.number().integer().min(1).default(1);
const limit = Joi.number().integer().min(1).max(100).default(20);
const uuid = Joi.string().uuid();

// GET /admin/users
export const listUsersQuerySchema = Joi.object({
  page,
  limit,
  search: Joi.string().trim().max(100),
  role: Joi.string().valid("CREATOR", "VIEWER", "ADMIN"),
  status: Joi.string().valid("ACTIVE", "SUSPENDED", "BANNED"),
}).required();

// PATCH /admin/users/:userId/status — ban/suspend/reactivate. A reason is
// required for the punitive transitions so the audit trail is never blank.
export const setUserStatusSchema = Joi.object({
  status: Joi.string().valid("ACTIVE", "SUSPENDED", "BANNED").required(),
  reason: Joi.string()
    .trim()
    .max(300)
    .when("status", { is: "ACTIVE", then: Joi.optional(), otherwise: Joi.required() }),
}).required();

// GET /admin/creators
export const listCreatorsQuerySchema = Joi.object({
  page,
  limit,
  search: Joi.string().trim().max(100),
  approvalStatus: Joi.string().valid("PENDING", "APPROVED", "REJECTED"),
  isFeatured: Joi.boolean(),
}).required();

// PATCH /admin/creators/:creatorProfileId
export const updateCreatorSchema = Joi.object({
  ratePerMinute: Joi.number().min(0).max(1000).precision(2),
  audioRatePerMinute: Joi.number().min(0).max(1000).precision(2),
  streamRatePerMinute: Joi.number().min(0).max(1000).precision(2),
  chatRatePerMinute: Joi.number().min(0).max(1000).precision(2),
  isFeatured: Joi.boolean(),
  approvalStatus: Joi.string().valid("PENDING", "APPROVED", "REJECTED"),
  reason: Joi.string().trim().max(300),
})
  .min(1)
  .required();

// GET /admin/calls
export const listCallsQuerySchema = Joi.object({
  page,
  limit,
  status: Joi.string().valid(
    "INITIATED",
    "RINGING",
    "ACCEPTED",
    "REJECTED",
    "MISSED",
    "ENDED",
    "CANCELLED",
    "LIVE"
  ),
  callType: Joi.string().valid("PRIVATE_CALL", "AUDIO_CALL", "LIVESTREAM"),
  userId: uuid,
  from: Joi.date().iso(),
  to: Joi.date().iso(),
}).required();

// GET /admin/payments/orders
export const listOrdersQuerySchema = Joi.object({
  page,
  limit,
  status: Joi.string().valid("PENDING", "SUCCESS", "FAILED"),
  search: Joi.string().trim().max(100),
}).required();

// GET /admin/payments/transactions
export const listTxnsQuerySchema = Joi.object({
  page,
  limit,
  type: Joi.string().valid(
    "TOPUP",
    "CALL_DEBIT",
    "CALL_EARNING",
    "REFUND",
    "ADMIN_ADJUSTMENT",
    "PAYOUT"
  ),
  userId: uuid,
}).required();

// POST /admin/wallets/:userId/adjust — signed whole points, never zero.
export const adjustWalletSchema = Joi.object({
  amount: Joi.number().integer().min(-100000).max(100000).invalid(0).required(),
  reason: Joi.string().trim().min(3).max(200).required(),
}).required();

// GET /admin/payouts
export const listPayoutsQuerySchema = Joi.object({
  page,
  limit,
  status: Joi.string().valid("PENDING", "PROCESSED", "REJECTED"),
}).required();

// POST /admin/payouts
export const createPayoutSchema = Joi.object({
  creatorUserId: uuid.required(),
  points: Joi.number().integer().min(1).max(1000000).required(),
  note: Joi.string().trim().max(300),
}).required();

// PATCH /admin/payouts/:payoutId
export const settlePayoutSchema = Joi.object({
  status: Joi.string().valid("PROCESSED", "REJECTED").required(),
  note: Joi.string().trim().max(300),
}).required();

// GET /admin/reports
export const listReportsQuerySchema = Joi.object({
  page,
  limit,
  status: Joi.string().valid("OPEN", "RESOLVED", "DISMISSED"),
}).required();

// PATCH /admin/reports/:reportId
export const resolveReportSchema = Joi.object({
  status: Joi.string().valid("RESOLVED", "DISMISSED").required(),
  resolution: Joi.string().trim().max(300),
}).required();

// DELETE /admin/messages/:messageType/:messageId
export const deleteMessageParamsSchema = Joi.object({
  messageType: Joi.string().valid("CALL_MESSAGE", "DIRECT_MESSAGE").required(),
  messageId: uuid.required(),
}).required();

export const deleteMessageBodySchema = Joi.object({
  reason: Joi.string().trim().min(3).max(300).required(),
}).required();

// GET /admin/audit-logs
export const listAuditLogsQuerySchema = Joi.object({
  page,
  limit,
  adminId: uuid,
  targetType: Joi.string().trim().max(30),
  action: Joi.string().trim().max(60),
}).required();
