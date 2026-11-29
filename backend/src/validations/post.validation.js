import Joi from "joi";

// POST /posts — create a post. Sent as multipart/form-data (optional image in
// the "media" field), so caption/visibility arrive as strings. At least one of
// caption/image is required — enforced in the service where the file is visible.
// Tags arrive either as a comma-separated string (multipart form field) or as a
// JSON array. Content is normalised in the service (lowercase, de-duplicated,
// capped at 10) — this only bounds the raw input.
const tagsField = Joi.alternatives()
  .try(Joi.array().items(Joi.string().max(40)).max(30), Joi.string().max(400).allow(""))
  .optional();

export const createPostSchema = Joi.object({
  caption: Joi.string().max(2000).allow("").optional(),
  visibility: Joi.string().valid("PUBLIC", "SUBSCRIBERS").default("PUBLIC"),
  tags: tagsField,
}).required();

// PATCH /posts/:id/tags — replace the whole tag list.
export const updateTagsSchema = Joi.object({
  tags: tagsField.default([]),
}).required();

// PATCH /posts/:id/visibility — flip a post between audiences.
export const updateVisibilitySchema = Joi.object({
  visibility: Joi.string().valid("PUBLIC", "SUBSCRIBERS").required(),
}).required();

// POST /posts/:id/share — where the link is being sent. Optional; defaults to a
// plain copied link. Must stay in sync with the PostShareChannel enum.
export const sharePostSchema = Joi.object({
  channel: Joi.string()
    .valid("LINK", "NATIVE", "WHATSAPP", "TELEGRAM", "TWITTER", "FACEBOOK", "OTHER")
    .default("LINK"),
}).required();

// Shared pagination + discovery filters for feed/list endpoints.
//   q     free text (creator name, caption, tag)
//   tags  comma-separated list; a post matches if it has ANY of them
//   type  content type: IMAGE (has a picture) | TEXT (caption only)
//   following  feed only — restrict to creators the viewer follows
export const listQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(20),
  q: Joi.string().trim().max(100).allow("").optional(),
  tags: Joi.alternatives()
    .try(Joi.array().items(Joi.string().max(40)).max(20), Joi.string().max(400).allow(""))
    .optional(),
  type: Joi.string().valid("ALL", "IMAGE", "TEXT").default("ALL"),
  following: Joi.boolean().default(false),
}).required();

// GET /posts/top — public landing-page strip: how many posts, and how far back
// "recent" reaches before the ranking falls back to newest-first.
export const topPostsQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(30).default(10),
  days: Joi.number().integer().min(1).max(365).default(30),
}).required();

// GET /posts/tags — how many tag suggestions to return.
export const tagQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(50).default(20),
}).required();

// POST /posts/:id/comments — create a comment on a post.
export const createCommentSchema = Joi.object({
  text: Joi.string().trim().min(1).max(1000),
  content: Joi.string().trim().min(1).max(1000),
})
  .or("text", "content")
  .required();

// GET /posts/:id/comments — list comments query.
export const commentQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
}).required();

// DELETE /posts/:id/comments/:commentId
export const commentParamsSchema = Joi.object({
  id: Joi.string().uuid().required(),
  commentId: Joi.string().uuid().required(),
}).required();

