import express from "express";
import {
  healthCheck,
  detailedHealthCheck,
} from "../controllers/health.controller.js";

const router = express.Router();

router.get("/", healthCheck);
router.get("/detailed", detailedHealthCheck);

export default router;
