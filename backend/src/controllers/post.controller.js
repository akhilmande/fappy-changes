import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import * as postService from "../services/post.service.js";

// Absolute origin of the frontend, used to build shareable post links. Prefers
// the configured CLIENT_URL (first entry of a comma-separated list), else falls
// back to the request's Origin/Referer. Mirrors the payment/subscription
// controllers' resolver.
const resolveFrontendUrl = (req) => {
  const fromEnv = (process.env.CLIENT_URL || process.env.FRONTEND_URL || "")
    .split(",")[0]
    .trim();
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv.replace(/\/$/, "");

  const referer = req.get("referer");
  const origin = req.get("origin") || (referer ? new URL(referer).origin : "");
  return /^https?:\/\//i.test(origin) ? origin.replace(/\/$/, "") : "";
};

// POST /posts — create a post (creator only). multipart/form-data; optional
// image in the "media" field, caption + visibility in the body.
export const createPost = asyncHandler(async (req, res) => {
  const post = await postService.createPost({
    creatorId: req.user.id,
    caption: req.body.caption,
    visibility: req.body.visibility,
    tags: req.body.tags,
    file: req.file,
  });
  return new ApiResponse(201, post, "Post created").send(res);
});

// Discovery filters shared by the feed and the list endpoints.
const filtersOf = (req) => ({
  page: req.query.page,
  limit: req.query.limit,
  q: req.query.q,
  tags: req.query.tags,
  type: req.query.type,
});

// GET /posts/mine — the creator's own posts (always unlocked).
export const listMine = asyncHandler(async (req, res) => {
  const result = await postService.listMyPosts({
    creatorId: req.user.id,
    ...filtersOf(req),
  });
  return new ApiResponse(200, result, "Your posts").send(res);
});

// GET /posts/feed — aggregated feed with per-post locking for the viewer,
// optionally filtered by creator name / tag / content type. `following=true`
// narrows it to the creators the viewer follows (the "Following" tab).
export const getFeed = asyncHandler(async (req, res) => {
  const result = await postService.getFeed({
    viewerId: req.user?.id,
    viewerRole: req.user?.role,
    ...filtersOf(req),
    following: req.query.following === true || req.query.following === "true",
  });
  return new ApiResponse(200, result, "Feed").send(res);
});

// GET /posts/creator/:creatorUserId — a creator's posts, locked as appropriate.
export const listByCreator = asyncHandler(async (req, res) => {
  const result = await postService.listByCreator({
    creatorUserId: req.params.creatorUserId,
    viewerId: req.user?.id,
    viewerRole: req.user?.role,
    ...filtersOf(req),
  });
  return new ApiResponse(200, result, "Creator posts").send(res);
});

// GET /posts/top — most-liked recent PUBLIC posts for the landing page.
// No auth: this is the shop window anonymous visitors see.
export const listTop = asyncHandler(async (req, res) => {
  const posts = await postService.listTopPosts({
    limit: req.query.limit,
    days: req.query.days,
  });
  return new ApiResponse(200, { posts }, "Top posts").send(res);
});

// GET /posts/tags — tags in use, most-used first, for the filter chips.
export const listTags = asyncHandler(async (req, res) => {
  const tags = await postService.listPopularTags({ limit: req.query.limit });
  return new ApiResponse(200, { tags }, "Popular tags").send(res);
});

// GET /posts/:id — a single post (the target of a share link).
export const getPost = asyncHandler(async (req, res) => {
  const post = await postService.getPostById({
    postId: req.params.id,
    viewerId: req.user?.id,
    viewerRole: req.user?.role,
  });
  return new ApiResponse(200, post, "Post").send(res);
});

// POST /posts/:id/like — like a post (idempotent).
export const likePost = asyncHandler(async (req, res) => {
  const result = await postService.likePost({ postId: req.params.id, userId: req.user.id });
  return new ApiResponse(200, result, "Post liked").send(res);
});

// DELETE /posts/:id/like — remove a like (idempotent).
export const unlikePost = asyncHandler(async (req, res) => {
  const result = await postService.unlikePost({ postId: req.params.id, userId: req.user.id });
  return new ApiResponse(200, result, "Like removed").send(res);
});

// POST /posts/:id/share — record a share and return the link to hand out.
export const sharePost = asyncHandler(async (req, res) => {
  const result = await postService.sharePost({
    postId: req.params.id,
    userId: req.user.id,
    channel: req.body.channel,
    origin: resolveFrontendUrl(req),
  });
  return new ApiResponse(200, result, "Post shared").send(res);
});

// PATCH /posts/:id/visibility — change a post's audience (author only).
export const updateVisibility = asyncHandler(async (req, res) => {
  const post = await postService.updatePostVisibility({
    postId: req.params.id,
    creatorId: req.user.id,
    visibility: req.body.visibility,
  });
  return new ApiResponse(200, post, "Post visibility updated").send(res);
});

// PATCH /posts/:id/tags — replace a post's discovery tags (author only).
export const updateTags = asyncHandler(async (req, res) => {
  const post = await postService.updatePostTags({
    postId: req.params.id,
    creatorId: req.user.id,
    tags: req.body.tags,
  });
  return new ApiResponse(200, post, "Post tags updated").send(res);
});

// DELETE /posts/:id — delete a post (author only).
export const deletePost = asyncHandler(async (req, res) => {
  const result = await postService.deletePost({
    postId: req.params.id,
    creatorId: req.user.id,
  });
  return new ApiResponse(200, result, "Post deleted").send(res);
});

// POST /posts/:id/comments — add a comment
export const addPostComment = asyncHandler(async (req, res) => {
  const comment = await postService.addComment({
    postId: req.params.id,
    userId: req.user.id,
    text: req.body.text,
    content: req.body.content,
  });
  return new ApiResponse(201, comment, "Comment added").send(res);
});

// GET /posts/:id/comments — list comments
export const getPostComments = asyncHandler(async (req, res) => {
  const result = await postService.getPostComments({
    postId: req.params.id,
    viewerId: req.user?.id,
    page: req.query.page ? parseInt(req.query.page, 10) : 1,
    limit: req.query.limit ? parseInt(req.query.limit, 10) : 50,
  });
  return new ApiResponse(200, result, "Post comments").send(res);
});

// DELETE /posts/:id/comments/:commentId — remove a comment
export const deletePostComment = asyncHandler(async (req, res) => {
  const result = await postService.deleteComment({
    postId: req.params.id,
    commentId: req.params.commentId,
    userId: req.user.id,
    userRole: req.user.role,
  });
  return new ApiResponse(200, result, "Comment deleted").send(res);
});

