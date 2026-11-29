import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import * as adminService from "../services/admin.service.js";
import * as auditService from "../services/audit.service.js";
import * as settingsService from "../services/settings.service.js";

// All handlers assume authMiddleware + requireRole("ADMIN") already ran, so
// req.user is a verified admin.

// GET /admin/metrics — dashboard totals + 30-day time-series.
export const getMetrics = asyncHandler(async (req, res) => {
  const data = await adminService.getDashboardMetrics();
  return new ApiResponse(200, data, "Metrics fetched").send(res);
});


// GET /admin/settings — the editable platform levers, with their bounds so the
// form can render and validate itself.
export const getSettings = asyncHandler(async (req, res) => {
  const settings = await settingsService.describeSettings();
  return new ApiResponse(200, { settings }, "Settings fetched").send(res);
});

// PATCH /admin/settings — change one or more levers. Audited like every other
// mutating admin action, with a before/after snapshot so a pricing change can
// be traced to whoever made it.
export const updateSettings = asyncHandler(async (req, res) => {
  const { before, after } = await settingsService.updateSettings(req.body);

  await auditService.record({
    adminId: req.user.id,
    action: "SETTINGS_UPDATE",
    targetType: "SETTINGS",
    targetId: Object.keys(req.body).join(","),
    before,
    after,
    reason: req.body.reason ?? null,
  });

  const settings = await settingsService.describeSettings();
  return new ApiResponse(200, { settings }, "Settings updated").send(res);
});

export const listUsers = asyncHandler(async (req, res) => {
  const data = await adminService.listUsers(req.query);
  return new ApiResponse(200, data, "Users fetched").send(res);
});

export const getUserDetail = asyncHandler(async (req, res) => {
  const user = await adminService.getUserDetail(req.params.userId);
  return new ApiResponse(200, { user }, "User fetched").send(res);
});

export const setUserStatus = asyncHandler(async (req, res) => {
  const user = await adminService.setUserStatus({
    adminId: req.user.id,
    userId: req.params.userId,
    status: req.body.status,
    reason: req.body.reason,
  });
  return new ApiResponse(200, { user }, `User status set to ${req.body.status}`).send(res);
});


export const listCreators = asyncHandler(async (req, res) => {
  const data = await adminService.listCreators(req.query);
  return new ApiResponse(200, data, "Creators fetched").send(res);
});

export const updateCreator = asyncHandler(async (req, res) => {
  const { reason, ...updates } = req.body;
  const creator = await adminService.updateCreator({
    adminId: req.user.id,
    creatorProfileId: req.params.creatorProfileId,
    updates,
    reason,
  });
  return new ApiResponse(200, { creator }, "Creator updated").send(res);
});


export const listCalls = asyncHandler(async (req, res) => {
  const data = await adminService.listCalls(req.query);
  return new ApiResponse(200, data, "Calls fetched").send(res);
});

export const getCallDetail = asyncHandler(async (req, res) => {
  const data = await adminService.getCallDetail(req.params.callId);
  return new ApiResponse(200, data, "Call fetched").send(res);
});


export const listPaymentOrders = asyncHandler(async (req, res) => {
  const data = await adminService.listPaymentOrders(req.query);
  return new ApiResponse(200, data, "Payment orders fetched").send(res);
});

export const listWalletTransactions = asyncHandler(async (req, res) => {
  const data = await adminService.listWalletTransactions(req.query);
  return new ApiResponse(200, data, "Wallet transactions fetched").send(res);
});

export const adjustWallet = asyncHandler(async (req, res) => {
  const data = await adminService.adjustWallet({
    adminId: req.user.id,
    userId: req.params.userId,
    amount: req.body.amount,
    reason: req.body.reason,
  });
  return new ApiResponse(200, data, "Wallet adjusted").send(res);
});


export const listPayouts = asyncHandler(async (req, res) => {
  const data = await adminService.listPayouts(req.query);
  return new ApiResponse(200, data, "Payouts fetched").send(res);
});

export const getCreatorEarnings = asyncHandler(async (req, res) => {
  const data = await adminService.getCreatorEarnings(req.query);
  return new ApiResponse(200, data, "Creator earnings fetched").send(res);
});

export const createPayout = asyncHandler(async (req, res) => {
  const payout = await adminService.createPayout({
    adminId: req.user.id,
    creatorUserId: req.body.creatorUserId,
    points: req.body.points,
    note: req.body.note,
  });
  return new ApiResponse(201, { payout }, "Payout created").send(res);
});

export const settlePayout = asyncHandler(async (req, res) => {
  const payout = await adminService.settlePayout({
    adminId: req.user.id,
    payoutId: req.params.payoutId,
    status: req.body.status,
    note: req.body.note,
  });
  return new ApiResponse(200, { payout }, `Payout ${req.body.status.toLowerCase()}`).send(res);
});


export const listReports = asyncHandler(async (req, res) => {
  const data = await adminService.listReports(req.query);
  return new ApiResponse(200, data, "Reports fetched").send(res);
});

export const resolveReport = asyncHandler(async (req, res) => {
  const report = await adminService.resolveReport({
    adminId: req.user.id,
    reportId: req.params.reportId,
    status: req.body.status,
    resolution: req.body.resolution,
  });
  return new ApiResponse(200, { report }, "Report updated").send(res);
});

export const deleteMessage = asyncHandler(async (req, res) => {
  const data = await adminService.deleteMessage({
    adminId: req.user.id,
    messageType: req.params.messageType,
    messageId: req.params.messageId,
    reason: req.body.reason,
  });
  return new ApiResponse(200, data, "Message deleted").send(res);
});


export const listAuditLogs = asyncHandler(async (req, res) => {
  const data = await auditService.list(req.query);
  return new ApiResponse(200, data, "Audit logs fetched").send(res);
});
