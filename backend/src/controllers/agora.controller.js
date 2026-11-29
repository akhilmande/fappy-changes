import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import {
  generateRtcToken,
  generateRtmToken,
} from "../services/agora.services.js";

const VALID_ROLES = ["publisher", "subscriber"];

export const getRtcToken = asyncHandler(async (req, res) => {
  const { channelName, uid, role = "publisher" } = req.body;

  if (!channelName || typeof channelName !== "string") {
    throw new ApiError(400, "channelName is required");
  }

  const numericUid = Number(uid);
  if (uid === undefined || uid === null || Number.isNaN(numericUid)) {
    throw new ApiError(400, "uid is required and must be a number");
  }

  if (!VALID_ROLES.includes(role)) {
    throw new ApiError(
      400,
      `role must be one of: ${VALID_ROLES.join(", ")}`
    );
  }

  const { token, expiresAt } = generateRtcToken({
    channelName,
    uid: numericUid,
    role,
  });

  return new ApiResponse(
    200,
    { token, uid: numericUid, channelName, role, expiresAt },
    "RTC token issued"
  ).send(res);
});

export const getRtmToken = asyncHandler(async (req, res) => {
  const { uid } = req.body;

  if (!uid || typeof uid !== "string") {
    throw new ApiError(400, "uid is required and must be a string");
  }

  const { token, expiresAt } = generateRtmToken({ uid });

  return new ApiResponse(
    200,
    { token, uid, expiresAt },
    "RTM token issued"
  ).send(res);
});
