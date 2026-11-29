import express from "express";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import * as settingsService from "../services/settings.service.js";

const router = express.Router();

// GET /settings — the handful of platform values the client needs to render
// promises it must keep ("30-second free preview", "first minute free").
// Public and unauthenticated: these are marketing claims shown before signup.
// The platform fee is NOT included — see settings.service.getPublicSettings.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const settings = await settingsService.getPublicSettings();
    return new ApiResponse(200, settings, "Platform settings").send(res);
  }),
);

export default router;
