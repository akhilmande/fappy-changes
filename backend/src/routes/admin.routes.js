import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  getMetrics,
  listUsers,
  getUserDetail,
  setUserStatus,
  listCreators,
  updateCreator,
  listCalls,
  getCallDetail,
  listPaymentOrders,
  listWalletTransactions,
  adjustWallet,
  listPayouts,
  getCreatorEarnings,
  createPayout,
  settlePayout,
  listReports,
  resolveReport,
  deleteMessage,
  listAuditLogs,
  getSettings,
  updateSettings,
} from "../controllers/admin.controller.js";
import {
  listUsersQuerySchema,
  setUserStatusSchema,
  listCreatorsQuerySchema,
  updateCreatorSchema,
  listCallsQuerySchema,
  listOrdersQuerySchema,
  listTxnsQuerySchema,
  adjustWalletSchema,
  listPayoutsQuerySchema,
  createPayoutSchema,
  settlePayoutSchema,
  listReportsQuerySchema,
  resolveReportSchema,
  deleteMessageParamsSchema,
  deleteMessageBodySchema,
  listAuditLogsQuerySchema,
} from "../validations/admin.validation.js";

const router = express.Router();

// Every admin endpoint requires a valid session AND the ADMIN role.
router.use(authMiddleware, requireRole("ADMIN"));

// Dashboard
router.get("/metrics", getMetrics);

// Users
router.get("/users", validate(listUsersQuerySchema, "query"), listUsers);
router.get("/users/:userId", getUserDetail);
router.patch("/users/:userId/status", validate(setUserStatusSchema, "body"), setUserStatus);

// Creators
router.get("/creators", validate(listCreatorsQuerySchema, "query"), listCreators);
router.patch(
  "/creators/:creatorProfileId",
  validate(updateCreatorSchema, "body"),
  updateCreator
);

// Calls
router.get("/calls", validate(listCallsQuerySchema, "query"), listCalls);
router.get("/calls/:callId", getCallDetail);

// Payments & wallets
router.get("/payments/orders", validate(listOrdersQuerySchema, "query"), listPaymentOrders);
router.get(
  "/payments/transactions",
  validate(listTxnsQuerySchema, "query"),
  listWalletTransactions
);
router.post("/wallets/:userId/adjust", validate(adjustWalletSchema, "body"), adjustWallet);

// Payouts
router.get("/payouts", validate(listPayoutsQuerySchema, "query"), listPayouts);
router.get("/payouts/earnings", getCreatorEarnings);
router.post("/payouts", validate(createPayoutSchema, "body"), createPayout);
router.patch("/payouts/:payoutId", validate(settlePayoutSchema, "body"), settlePayout);

// Moderation
router.get("/reports", validate(listReportsQuerySchema, "query"), listReports);
router.patch("/reports/:reportId", validate(resolveReportSchema, "body"), resolveReport);
router.delete(
  "/messages/:messageType/:messageId",
  validate(deleteMessageParamsSchema, "params"),
  validate(deleteMessageBodySchema, "body"),
  deleteMessage
);

// Platform settings — the runtime commercial levers (free preview length,
// free call time, platform fee). Validation of ranges lives in the service,
// which owns the definitions.
router.get("/settings", getSettings);
router.patch("/settings", updateSettings);

// Audit log
router.get("/audit-logs", validate(listAuditLogsQuerySchema, "query"), listAuditLogs);

export default router;
