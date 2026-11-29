import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import { GIFTS } from "../config/gifts.js";

// Public gift catalog — the single source of truth the frontend renders. The
// value shown here is exactly what the server will charge (see gift.service).
export const getGiftCatalog = asyncHandler(async (req, res) => {
  return new ApiResponse(200, GIFTS, "Gift catalog").send(res);
});
