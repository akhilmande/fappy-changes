import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import { onboard, getMe, updateMe } from "../controllers/viewer.controller.js";
import {
  onboardViewerSchema,
  updateViewerSchema,
} from "../validations/viewer.validation.js";

const router = express.Router();

router.use(authMiddleware, requireRole("VIEWER"));

router.post("/onboard", validate(onboardViewerSchema, "body"), onboard);
router.get("/me", getMe);
router.patch("/me", validate(updateViewerSchema, "body"), updateMe);

export default router;
