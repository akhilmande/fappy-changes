import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  follow,
  unfollow,
  status,
  listFollowing,
  listFollowingIds,
  listMyFollowers,
  listCreatorFollowers,
  counts,
} from "../controllers/follow.controller.js";
import { followListQuerySchema } from "../validations/follow.validation.js";

const router = express.Router();

// Following is a members-only feature — you follow *as* a signed-in account.
router.use(authMiddleware);

// --- My graph -------------------------------------------------------------
// Literal paths first so they aren't swallowed by the ":creatorUserId" params.
router.get("/following", validate(followListQuerySchema, "query"), listFollowing);
router.get("/ids", listFollowingIds);
router.get("/followers", requireRole("CREATOR"), validate(followListQuerySchema, "query"), listMyFollowers);

// --- A specific creator ---------------------------------------------------
router.get("/status/:creatorUserId", status);
router.get("/counts/:userId", counts);
router.get(
  "/creator/:creatorUserId/followers",
  validate(followListQuerySchema, "query"),
  listCreatorFollowers,
);

// --- Follow / unfollow (both idempotent) ----------------------------------
router.post("/:creatorUserId", follow);
router.delete("/:creatorUserId", unfollow);

export default router;
