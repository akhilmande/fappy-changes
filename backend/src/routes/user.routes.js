import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { uploadAvatar as uploadAvatarMiddleware, handleUploadError } from "../middlewares/upload.middleware.js";
import { uploadAvatar } from "../controllers/user.controller.js";

const router = express.Router();

// PATCH /api/v1/users/me/avatar
// multipart/form-data with field name "avatar"
router.patch(
  "/me/avatar",
  authMiddleware,
  uploadAvatarMiddleware.single("avatar"),
  uploadAvatar,
  handleUploadError
);

export default router;
