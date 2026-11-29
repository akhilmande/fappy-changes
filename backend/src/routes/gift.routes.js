import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { getGiftCatalog } from "../controllers/gift.controller.js";

const router = express.Router();

router.use(authMiddleware);

// GET /api/v1/gifts — the catalog the client renders in the gift picker.
router.get("/", getGiftCatalog);

export default router;
