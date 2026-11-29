import * as creatorService from "../services/creator.service.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import ApiError from "../utils/apiError.js";

export const onboard = asyncHandler(async (req, res) => {
  const profile = await creatorService.createCreatorProfile(
    req.user.id,
    req.body
  );
  return new ApiResponse(201, profile, "Creator profile created").send(res);
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await creatorService.getCreatorProfileByUserId(req.user.id);
  return new ApiResponse(200, profile, "Creator profile fetched").send(res);
});

export const updateMe = asyncHandler(async (req, res) => {
  const profile = await creatorService.updateCreatorProfile(
    req.user.id,
    req.body
  );
  return new ApiResponse(200, profile, "Creator profile updated").send(res);
});

export const getCreatorCount = asyncHandler(async (req, res) => {
  const counts = await creatorService.countCreators();
  return new ApiResponse(200, counts, "Creator counts fetched").send(res);
});

export const getCreatorList = asyncHandler(async (req, res) => {
  const data = await creatorService.listCreators({
    page: req.query.page,
    limit: req.query.limit,
    onboarded: req.query.onboarded,
    // Optional — this route is public, so there may be no signed-in requester.
    requesterId: req.user?.id,
  });
  return new ApiResponse(200, data, "Creators fetched").send(res);
});

// GET /creator/top — the most-followed creators for the public landing page.
// No auth: this is the shop window anonymous visitors see.
export const getTopCreators = asyncHandler(async (req, res) => {
  const creators = await creatorService.listTopCreators({ limit: req.query.limit });
  return new ApiResponse(200, { creators }, "Top creators fetched").send(res);
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  const profile = await creatorService.getPublicCreatorProfile(
    req.params.userId,
    req.user?.id
  );
  return new ApiResponse(200, profile, "Creator profile fetched").send(res);
});

export const getRates = asyncHandler(async (req, res) => {
  const userId = req.params.userId || req.user?.id;
  if (!userId) throw new ApiError(400, "User ID is required");
  const rates = await creatorService.getCreatorRates(userId);
  return new ApiResponse(200, rates, "Creator rates fetched").send(res);
});

export const updateRates = asyncHandler(async (req, res) => {
  const rates = await creatorService.updateCreatorRates(req.user.id, req.body);
  return new ApiResponse(200, rates, "Rates updated").send(res);
});
