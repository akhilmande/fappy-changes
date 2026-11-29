import * as viewerService from "../services/viewer.service.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";

export const onboard = asyncHandler(async (req, res) => {
  const profile = await viewerService.createViewerProfile(
    req.user.id,
    req.body
  );
  return new ApiResponse(201, profile, "Viewer profile created").send(res);
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await viewerService.getViewerProfileByUserId(req.user.id);
  return new ApiResponse(200, profile, "Viewer profile fetched").send(res);
});

export const updateMe = asyncHandler(async (req, res) => {
  const profile = await viewerService.updateViewerProfile(
    req.user.id,
    req.body
  );
  return new ApiResponse(200, profile, "Viewer profile updated").send(res);
});
