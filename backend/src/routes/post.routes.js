import express from "express";
import authMiddleware, { requireRole } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.middleware.js";
import { uploadPostMedia, handleUploadError } from "../middlewares/upload.middleware.js";
import {
  createPost,
  listMine,
  getFeed,
  listByCreator,
  listTags,
  listTop,
  getPost,
  likePost,
  unlikePost,
  sharePost,
  addPostComment,
  getPostComments,
  deletePostComment,
  updateVisibility,
  updateTags,
  deletePost,
} from "../controllers/post.controller.js";
import {
  createPostSchema,
  updateVisibilitySchema,
  updateTagsSchema,
  sharePostSchema,
  createCommentSchema,
  commentQuerySchema,
  commentParamsSchema,
  listQuerySchema,
  tagQuerySchema,
  topPostsQuerySchema,
} from "../validations/post.validation.js";

const router = express.Router();

// --- Public (no auth) ------------------------------------------------------
// The landing page's "Trending posts" strip, for logged-out visitors. Declared
// ABOVE the authMiddleware below so it stays reachable without a token. The
// service hard-restricts it to PUBLIC posts — premium posts are never returned
// here, not even in locked form.
router.get("/top", validate(topPostsQuerySchema, "query"), listTop);

// Everything past this line requires an authenticated user (the feed itself is
// members-only; anonymous browsing isn't a thing on this platform).
router.use(authMiddleware);

// --- Consumption (any signed-in user) -------------------------------------
router.get("/feed", validate(listQuerySchema, "query"), getFeed);
router.get("/tags", validate(tagQuerySchema, "query"), listTags);
router.get("/creator/:creatorUserId", validate(listQuerySchema, "query"), listByCreator);

// --- Authoring / management (creators only) -------------------------------
router.get("/mine", requireRole("CREATOR"), validate(listQuerySchema, "query"), listMine);

// --- Engagement (any signed-in user, including the author) ----------------
// Declared before the bare "/:id" GET so the literal paths above still win.
router.post("/:id/like", likePost);
router.delete("/:id/like", unlikePost);
router.post("/:id/share", validate(sharePostSchema, "body"), sharePost);
router.get("/:id/comments", validate(commentQuerySchema, "query"), getPostComments);
router.post("/:id/comments", validate(createCommentSchema, "body"), addPostComment);
router.delete(
  "/:id/comments/:commentId",
  validate(commentParamsSchema, "params"),
  deletePostComment,
);

// Single post — the destination of a share link. Kept last among GETs so
// "/feed", "/mine" and "/creator/:id" aren't swallowed by the :id param.
router.get("/:id", getPost);

// Create: multipart with an optional "media" image. Multer runs first so
// req.body (caption/visibility) is populated before validation.
router.post(
  "/",
  requireRole("CREATOR"),
  uploadPostMedia,
  validate(createPostSchema, "body"),
  createPost,
  handleUploadError,
);

router.patch(
  "/:id/visibility",
  requireRole("CREATOR"),
  validate(updateVisibilitySchema, "body"),
  updateVisibility,
);

router.patch(
  "/:id/tags",
  requireRole("CREATOR"),
  validate(updateTagsSchema, "body"),
  updateTags,
);

router.delete("/:id", requireRole("CREATOR"), deletePost);

export default router;
