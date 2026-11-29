import * as availabilityService from "../services/availability.service.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";

export const heartbeat = asyncHandler(async (req, res) => {
  const result = await availabilityService.setCreatorOnline(req.user.id);
  return new ApiResponse(200, result, "Heartbeat recorded").send(res);
});

export const goOffline = asyncHandler(async (req, res) => {
  const result = await availabilityService.setCreatorOffline(req.user.id);
  return new ApiResponse(200, result, "Marked offline").send(res);
});

// Set explicit presence state (online/in_call/streaming). Used by the
// frontend when entering/leaving a call or going live so other viewers
// see the right badge on the creator's profile.
export const updateStatus = asyncHandler(async (req, res) => {
  const result = await availabilityService.setCreatorStatus(req.user.id, req.body.status);
  return new ApiResponse(200, result, "Status updated").send(res);
});

export const getOnlineCreators = asyncHandler(async (req, res) => {
  const data = await availabilityService.getOnlineCreatorsWithProfile({
    limit: req.query.limit,
    gender: req.query.gender,
    lat: req.query.lat,
    lng: req.query.lng,
  });
  return new ApiResponse(200, data, "Online creators fetched").send(res);
});

export const getCount = asyncHandler(async (req, res) => {
  const count = await availabilityService.getOnlineCount();
  return new ApiResponse(200, { count }, "Online creator count fetched").send(res);
});

export const checkCreatorStatus = asyncHandler(async (req, res) => {
  const status = await availabilityService.isCreatorOnline(req.params.userId);
  return new ApiResponse(200, status, "Creator status fetched").send(res);
});
