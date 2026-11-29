import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import * as callsService from "../services/calls.service.js";

// Caller = the authenticated user. For PRIVATE_CALL / AUDIO_CALL the body
// MUST include calleeUserId (the creator). For LIVESTREAM, the caller is
// the host.
export const initiate = asyncHandler(async (req, res) => {
  const { callType = "PRIVATE_CALL", calleeUserId } = req.body;

  const call =
    callType === "LIVESTREAM"
      ? await callsService.initiateLivestream({ callerId: req.user.id })
      : await callsService.initiatePrivateCall({
          callerId: req.user.id,
          calleeUserId,
          callType,
        });

  return new ApiResponse(201, call, "Call initiated").send(res);
});

// Token endpoint — the only safe way to obtain an Agora RTC token in this app.
// Authorization happens inside issueCallToken (channel-participant check).
export const getToken = asyncHandler(async (req, res) => {
  const { callId, role } = req.body;
  const result = await callsService.issueCallToken({
    callId,
    requesterId: req.user.id,
    requestedRole: role,
  });
  return new ApiResponse(200, result, "Call token issued").send(res);
});

export const updateStatus = asyncHandler(async (req, res) => {
  const updated = await callsService.updateCallStatus({
    callId: req.params.id,
    requesterId: req.user.id,
    status: req.body.status,
  });
  return new ApiResponse(200, updated, "Call status updated").send(res);
});

export const getHistory = asyncHandler(async (req, res) => {
  const data = await callsService.getCallHistoryForUser({
    userId: req.user.id,
    page: req.query.page,
    limit: req.query.limit,
    callType: req.query.callType,
  });
  return new ApiResponse(200, data, "Call history fetched").send(res);
});

export const getActiveLivestream = asyncHandler(async (req, res) => {
  const call = await callsService.getActiveLivestreamForCreator({
    creatorUserId: req.params.creatorUserId,
  });
  return new ApiResponse(200, call, call ? "Active livestream found" : "No active livestream").send(
    res
  );
});
