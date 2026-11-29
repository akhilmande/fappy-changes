import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import storage from "../utils/storage/s3.storage.js";
import { isSubscribed, activeSubscribedCreatorIds } from "./subscription.service.js";
import { followedCreatorIds, followingIdsOf } from "./follow.service.js";

// A post is "locked" for a given viewer when it's SUBSCRIBERS-only and the
// viewer isn't the author and doesn't hold an active subscription to THIS post's creator.
// Locked posts never leak their media: we withhold the storage key entirely and only
// presign a view URL for unlocked posts. The caption is kept as a teaser.
const isLockedFor = (post, { viewerId, viewerRole, viewerSubscribed, subscribedCreatorIds }) => {
  if (post.visibility !== "SUBSCRIBERS") return false;
  if (viewerRole === "ADMIN") return false; // admins see all posts for moderation
  if (viewerId && post.creatorId === viewerId) return false; // author sees own posts
  if (subscribedCreatorIds instanceof Set) {
    return !subscribedCreatorIds.has(post.creatorId);
  }
  return !viewerSubscribed;
};

// Shape a post row for API responses, applying the lock rule. `locked` is the
// flag the frontend uses to render the blurred subscribe-prompt overlay.
// `ctx.likedPostIds` (a Set) carries the viewer's likes for the current page so
// the list endpoints answer "did I like this?" with one extra query, not N.
const toPublicPost = async (post, ctx) => {
  const locked = isLockedFor(post, ctx);
  return {
    id: post.id,
    caption: locked ? null : post.caption,
    visibility: post.visibility,
    mediaType: post.mediaType,
    // Only unlocked posts get a (short-lived, presigned) media URL.
    mediaUrl: !locked && post.mediaKey ? await storage.getViewUrl(post.mediaKey) : null,
    hasMedia: !!post.mediaKey,
    locked,
    likeCount: post._count?.likes ?? 0,
    shareCount: post._count?.shares ?? 0,
    commentCount: post._count?.comments ?? 0,
    commentsCount: post._count?.comments ?? 0,
    comments: post._count?.comments ?? 0,
    likedByMe: ctx.likedPostIds ? ctx.likedPostIds.has(post.id) : false,
    // Lets the card render a Follow button in the right state without a
    // per-post request. Undefined set ⇒ the caller didn't ask (own posts).
    followingCreator: ctx.followedCreatorIds
      ? ctx.followedCreatorIds.has(post.creatorId)
      : false,
    tags: post.tags || [],
    createdAt: post.createdAt,
    creator: post.creator
      ? {
          id: post.creator.id,
          name: post.creator.name,
          avatarUrl: post.creator.avatarUrl
            ? await storage.resolvePictureRef(post.creator.avatarUrl)
            : null,
        }
      : undefined,
  };
};

const CREATOR_SELECT = { select: { id: true, name: true, avatarUrl: true } };

// Engagement counters come straight from the relation counts — no denormalised
// column to drift out of sync with the like/share/comment rows.
const POST_INCLUDE = {
  creator: CREATOR_SELECT,
  _count: { select: { likes: true, shares: true, comments: true } },
};

// Which of these posts has the viewer already liked? One query per page.
const likedIdsFor = async (viewerId, posts) => {
  if (!viewerId || posts.length === 0) return new Set();
  const rows = await prisma.postLike.findMany({
    where: { userId: viewerId, postId: { in: posts.map((p) => p.id) } },
    select: { postId: true },
  });
  return new Set(rows.map((r) => r.postId));
};

// Which of these posts' creators does the viewer follow? Also one query per
// page — same bulk shape as likedIdsFor.
const followedIdsFor = async (viewerId, posts) => {
  if (!viewerId || posts.length === 0) return new Set();
  return followedCreatorIds(
    viewerId,
    posts.map((p) => p.creatorId),
  );
};

// --- Tags & search --------------------------------------------------------

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30; // matches the @db.VarChar(30) on the column

// Normalise tags to one canonical form so search actually matches: strip
// leading '#', lowercase, collapse whitespace to hyphens, drop anything that
// isn't a letter/digit/hyphen, de-duplicate, and cap the count. Accepts either
// an array (JSON body) or a comma-separated string (multipart form field).
export const normalizeTags = (input) => {
  if (input === undefined || input === null) return [];
  const raw = Array.isArray(input) ? input : String(input).split(",");

  const out = [];
  for (const item of raw) {
    const tag = String(item)
      .trim()
      .replace(/^#+/, "")
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-{2,}/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, MAX_TAG_LENGTH);

    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
};

// Translate the discovery filters into a Prisma `where`. All three narrow the
// same result set (AND); within `tags`, matching ANY selected tag (OR) is what
// multi-select chips imply.
//
//   q     — free text over caption, creator name and tags
//   tags  — already-normalised tag list
//   type  — IMAGE (has media) | TEXT (no media) | ALL
//
// NOTE: search deliberately spans locked posts too. Captions are public teasers
// by design, and hiding premium posts from search would defeat the paywall's
// purpose — you can find it, you just can't see the media until you subscribe.
const buildDiscoveryWhere = ({ q, tags, type } = {}) => {
  const and = [];

  const term = (q || "").trim();
  if (term) {
    and.push({
      OR: [
        { caption: { contains: term, mode: "insensitive" } },
        { creator: { name: { contains: term, mode: "insensitive" } } },
        { tags: { hasSome: normalizeTags(term) } },
      ],
    });
  }

  const tagList = normalizeTags(tags);
  if (tagList.length) and.push({ tags: { hasSome: tagList } });

  if (type === "IMAGE") and.push({ mediaKey: { not: null } });
  else if (type === "TEXT") and.push({ mediaKey: null });

  return and.length ? { AND: and } : {};
};

// The tags actually in use, most-used first — powers the filter chips so users
// pick from real tags instead of guessing. Prisma can't group by a scalar list,
// hence the unnest. `limit` is coerced to an integer before interpolation.
export const listPopularTags = async ({ limit = 20 } = {}) => {
  const take = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 50);
  const rows = await prisma.$queryRaw`
    SELECT tag, COUNT(*)::int AS count
    FROM posts, unnest(tags) AS tag
    GROUP BY tag
    ORDER BY count DESC, tag ASC
    LIMIT ${take}
  `;
  return rows.map((r) => ({ tag: r.tag, count: Number(r.count) }));
};

// --- Public landing page --------------------------------------------------

// The most-liked recent posts, for the logged-out landing page.
//
// SAFETY: this is the only post endpoint anonymous visitors can reach, so it is
// hard-restricted to PUBLIC posts. Premium (SUBSCRIBERS) posts are excluded
// outright rather than returned "locked" — no caption, no counts, nothing. The
// paywall's teaser behaviour is for signed-in users; the shop window doesn't
// even hint at what's behind it.
//
// "Recent" is a rolling window ranked by likes. If too few posts land in the
// window (quiet week, new platform) it BACKFILLS with the newest public posts
// so the strip is never half-empty — same graceful-degradation rule as the
// top-creators strip.
export const listTopPosts = async ({ limit = 10, days = 30 } = {}) => {
  const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 30);
  const windowDays = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  // Only posts from creators in good standing — the front page must not
  // advertise a suspended or half-onboarded account's content.
  const visible = {
    visibility: "PUBLIC",
    creator: {
      status: "ACTIVE",
      creatorProfile: { is: { isOnboarded: true, approvalStatus: "APPROVED" } },
    },
  };

  const select = {
    id: true,
    caption: true,
    mediaKey: true,
    mediaType: true,
    tags: true,
    createdAt: true,
    creator: CREATOR_SELECT,
    _count: { select: { likes: true, comments: true } },
  };

  const ranked = await prisma.post.findMany({
    where: { ...visible, createdAt: { gte: since } },
    orderBy: [{ likes: { _count: "desc" } }, { createdAt: "desc" }],
    take,
    select,
  });

  let selected = ranked;
  if (selected.length < take) {
    const backfill = await prisma.post.findMany({
      where: { ...visible, id: { notIn: selected.map((p) => p.id) } },
      orderBy: { createdAt: "desc" },
      take: take - selected.length,
      select,
    });
    selected = [...selected, ...backfill];
  }

  return Promise.all(
    selected.map(async (post) => ({
      id: post.id,
      caption: post.caption,
      // Safe to presign: only PUBLIC posts ever reach this point.
      mediaUrl: post.mediaKey ? await storage.getViewUrl(post.mediaKey) : null,
      mediaType: post.mediaType,
      hasMedia: !!post.mediaKey,
      likeCount: post._count?.likes ?? 0,
      commentCount: post._count?.comments ?? 0,
      comments: post._count?.comments ?? 0,
      tags: post.tags || [],
      createdAt: post.createdAt,
      creator: {
        id: post.creator.id,
        name: post.creator.name,
        avatarUrl: post.creator.avatarUrl
          ? await storage.resolvePictureRef(post.creator.avatarUrl)
          : null,
      },
    })),
  );
};

// Create a post. `file` (optional) is a multer memory file for the image; a
// text-only post omits it. Requires a non-empty caption when there's no media
// so a post always carries something.
export const createPost = async ({ creatorId, caption, visibility, tags, file }) => {
  const trimmed = (caption || "").trim();
  if (!trimmed && !file) {
    throw new ApiError(400, "A post needs a caption or an image");
  }

  let mediaKey = null;
  let mediaType = null;
  if (file) {
    mediaKey = await storage.save(file, { prefix: "posts" });
    const isVideo =
      file.mimetype?.startsWith("video/") ||
      /\.(mp4|webm|mov|quicktime|mkv|ogg)$/i.test(file.originalname || "");
    mediaType = isVideo ? "VIDEO" : "IMAGE";
  }

  try {
    const post = await prisma.post.create({
      data: {
        creatorId,
        caption: trimmed || null,
        visibility: visibility === "SUBSCRIBERS" ? "SUBSCRIBERS" : "PUBLIC",
        tags: normalizeTags(tags),
        mediaKey,
        mediaType,
      },
      include: POST_INCLUDE,
    });
    // The author always sees their own post unlocked. Brand new ⇒ no likes yet.
    return toPublicPost(post, { viewerId: creatorId, viewerSubscribed: true, likedPostIds: new Set() });
  } catch (err) {
    if (mediaKey) await storage.remove(mediaKey); // don't orphan the upload
    throw err;
  }
};

// A creator's own posts (always unlocked — it's their content). Paginated, and
// searchable with the same filters as the public feed.
export const listMyPosts = async ({ creatorId, page = 1, limit = 20, q, tags, type }) => {
  const skip = (page - 1) * limit;
  const where = { creatorId, ...buildDiscoveryWhere({ q, tags, type }) };
  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: POST_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  const ctx = {
    viewerId: creatorId,
    viewerSubscribed: true,
    likedPostIds: await likedIdsFor(creatorId, posts),
  };
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    posts: await Promise.all(posts.map((p) => toPublicPost(p, ctx))),
  };
};

// The aggregated feed across all creators, newest-first, with per-post locking
// applied for the requesting viewer. One subscription check per request — and
// that single check covers EVERY creator, which is the whole point of the
// platform subscription (there is no per-creator unlock).
//
// Optional discovery filters (q / tags / type) narrow the feed; they never
// widen what the viewer is allowed to see.
// `following: true` narrows the feed to creators the viewer follows — the
// "Following" tab. Following NEVER unlocks premium media (that's the paid
// subscription's job), it only chooses whose posts you see.
export const getFeed = async ({ viewerId, viewerRole, page = 1, limit = 20, q, tags, type, following }) => {
  const skip = (page - 1) * limit;
  const subscribedCreatorIds = viewerId ? await activeSubscribedCreatorIds(viewerId) : new Set();
  const where = buildDiscoveryWhere({ q, tags, type });

  if (following) {
    const ids = await followingIdsOf(viewerId);
    if (ids.length === 0) {
      return { total: 0, page, limit, totalPages: 0, subscribedCreatorIds: Array.from(subscribedCreatorIds), following: true, posts: [] };
    }
    where.creatorId = { in: ids };
  }

  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: POST_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  const [likedPostIds, followedIds] = await Promise.all([
    likedIdsFor(viewerId, posts),
    followedIdsFor(viewerId, posts),
  ]);
  const ctx = {
    viewerId,
    viewerRole,
    subscribedCreatorIds,
    likedPostIds,
    followedCreatorIds: followedIds,
  };
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    following: !!following,
    posts: await Promise.all(posts.map((p) => toPublicPost(p, ctx))),
  };
};

// A single creator's posts as seen by the requesting viewer (for the public
// profile). Same locking rule as the feed.
export const listByCreator = async ({ creatorUserId, viewerId, viewerRole, page = 1, limit = 20, q, tags, type }) => {
  const skip = (page - 1) * limit;
  const viewerSubscribed = viewerId ? await isSubscribed(viewerId, creatorUserId) : false;
  const where = { creatorId: creatorUserId, ...buildDiscoveryWhere({ q, tags, type }) };

  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: POST_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  const ctx = {
    viewerId,
    viewerRole,
    viewerSubscribed,
    likedPostIds: await likedIdsFor(viewerId, posts),
    followedCreatorIds: await followedIdsFor(viewerId, posts),
  };
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    posts: await Promise.all(posts.map((p) => toPublicPost(p, ctx))),
  };
};

// A single post as seen by the requesting viewer — the destination a share link
// points at (/posts/:id). Same locking rule as the feed.
export const getPostById = async ({ postId, viewerId, viewerRole }) => {
  const post = await prisma.post.findUnique({ where: { id: postId }, include: POST_INCLUDE });
  if (!post) throw new ApiError(404, "Post not found");

  const viewerSubscribed = viewerId ? await isSubscribed(viewerId, post.creatorId) : false;
  return toPublicPost(post, {
    viewerId,
    viewerRole,
    viewerSubscribed,
    likedPostIds: await likedIdsFor(viewerId, [post]),
    followedCreatorIds: await followedIdsFor(viewerId, [post]),
  });
};

// Change a post's audience (PUBLIC ⇄ SUBSCRIBERS). Only the author may do this.
export const updatePostVisibility = async ({ postId, creatorId, visibility }) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError(404, "Post not found");
  if (post.creatorId !== creatorId) throw new ApiError(403, "Not your post");

  const updated = await prisma.post.update({
    where: { id: postId },
    data: { visibility: visibility === "SUBSCRIBERS" ? "SUBSCRIBERS" : "PUBLIC" },
    include: { creator: CREATOR_SELECT },
  });
  return toPublicPost(updated, {
    viewerId: creatorId,
    viewerSubscribed: true,
    likedPostIds: await likedIdsFor(creatorId, [updated]),
  });
};

// Replace a post's tags (author only). Whole-list replace, not a merge — the
// editor sends the final set. Lets creators tag posts made before tags existed.
export const updatePostTags = async ({ postId, creatorId, tags }) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError(404, "Post not found");
  if (post.creatorId !== creatorId) throw new ApiError(403, "Not your post");

  const updated = await prisma.post.update({
    where: { id: postId },
    data: { tags: normalizeTags(tags) },
    include: POST_INCLUDE,
  });
  return toPublicPost(updated, {
    viewerId: creatorId,
    viewerSubscribed: true,
    likedPostIds: await likedIdsFor(creatorId, [updated]),
  });
};

// Delete a post (author only). Removes the media object after the row is gone.
export const deletePost = async ({ postId, creatorId }) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError(404, "Post not found");
  if (post.creatorId !== creatorId) throw new ApiError(403, "Not your post");

  await prisma.post.delete({ where: { id: postId } });
  if (post.mediaKey) await storage.remove(post.mediaKey);
  return { id: postId };
};

// --- Engagement -----------------------------------------------------------

// The counters after a like/share, in the shape the frontend merges into its
// cached post. Read AFTER the write so concurrent likes can't report a stale
// number back to the user who just tapped.
const engagementOf = async (postId, userId) => {
  const [likeCount, shareCount, commentCount, mine] = await Promise.all([
    prisma.postLike.count({ where: { postId } }),
    prisma.postShare.count({ where: { postId } }),
    prisma.comment.count({ where: { postId } }),
    prisma.postLike.findUnique({ where: { postId_userId: { postId, userId } } }),
  ]);
  return { id: postId, likeCount, shareCount, commentCount, likedByMe: !!mine };
};

// Load a post and reject interaction the viewer isn't entitled to. Liking a
// locked (subscribers-only) post is refused — you can't endorse what you can't
// see, and it would let non-subscribers farm engagement on premium content.
const loadInteractablePost = async (postId, userId, { requireUnlocked }) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError(404, "Post not found");

  if (requireUnlocked) {
    const viewerSubscribed = await isSubscribed(userId, post.creatorId);
    if (isLockedFor(post, { viewerId: userId, viewerSubscribed })) {
      throw new ApiError(403, "Subscribe to this creator to interact with this post");
    }
  }
  return post;
};

// Like a post. Idempotent: the unique (postId, userId) constraint means a
// repeat tap is a no-op rather than a duplicate row or an error.
export const likePost = async ({ postId, userId }) => {
  await loadInteractablePost(postId, userId, { requireUnlocked: true });

  await prisma.postLike.upsert({
    where: { postId_userId: { postId, userId } },
    create: { postId, userId },
    update: {},
  });
  return engagementOf(postId, userId);
};

// Remove a like. Also idempotent — unliking something you never liked succeeds
// quietly so a double-tap race can't 404 the user.
export const unlikePost = async ({ postId, userId }) => {
  await loadInteractablePost(postId, userId, { requireUnlocked: false });

  await prisma.postLike.deleteMany({ where: { postId, userId } });
  return engagementOf(postId, userId);
};

// Record a share and hand back the canonical link. Locked posts ARE shareable:
// the recipient just lands on the paywall, which is the point. `origin` is the
// resolved frontend origin (see the controller) — the service never guesses it.
export const sharePost = async ({ postId, userId, channel, origin }) => {
  await loadInteractablePost(postId, userId, { requireUnlocked: false });

  await prisma.postShare.create({
    data: { postId, userId, channel: channel || "LINK" },
  });

  const engagement = await engagementOf(postId, userId);
  return { ...engagement, shareUrl: origin ? `${origin}/posts/${postId}` : null };
};

// Shape a comment row for public API response.
const toPublicComment = async (comment) => ({
  id: comment.id,
  postId: comment.postId,
  userId: comment.userId,
  text: comment.text,
  content: comment.text,
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt,
  user: comment.user
    ? {
        id: comment.user.id,
        name: comment.user.name,
        avatarUrl: comment.user.avatarUrl
          ? await storage.resolvePictureRef(comment.user.avatarUrl)
          : null,
        role: comment.user.role,
      }
    : null,
});

// Add a comment to a post.
export const addComment = async ({ postId, userId, text, content }) => {
  const commentText = (text || content || "").trim();
  if (!commentText) {
    throw new ApiError(400, "Comment cannot be empty");
  }
  if (commentText.length > 1000) {
    throw new ApiError(400, "Comment cannot exceed 1000 characters");
  }

  // Ensure post exists and user has access to interact with it
  await loadInteractablePost(postId, userId, { requireUnlocked: true });

  const comment = await prisma.comment.create({
    data: {
      postId,
      userId,
      text: commentText,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          role: true,
        },
      },
    },
  });

  const commentCount = await prisma.comment.count({ where: { postId } });
  const formatted = await toPublicComment(comment);

  return {
    ...formatted,
    commentCount,
  };
};

// Fetch comments for a post.
export const getPostComments = async ({ postId, viewerId, page = 1, limit = 50 }) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError(404, "Post not found");

  if (post.visibility === "SUBSCRIBERS") {
    const viewerSubscribed = viewerId ? await isSubscribed(viewerId, post.creatorId) : false;
    if (isLockedFor(post, { viewerId, viewerSubscribed })) {
      throw new ApiError(403, "Subscribe to this creator to view comments on this post");
    }
  }

  const skip = (page - 1) * limit;
  const [total, rows] = await Promise.all([
    prisma.comment.count({ where: { postId } }),
    prisma.comment.findMany({
      where: { postId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  const comments = await Promise.all(rows.map(toPublicComment));

  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    comments,
  };
};

// Delete a comment (author, post creator, or admin).
export const deleteComment = async ({ postId, commentId, userId, userRole }) => {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: { post: { select: { id: true, creatorId: true } } },
  });
  if (!comment || comment.postId !== postId) {
    throw new ApiError(404, "Comment not found");
  }

  const isAuthor = comment.userId === userId;
  const isPostCreator = comment.post.creatorId === userId;
  const isAdmin = userRole === "ADMIN";

  if (!isAuthor && !isPostCreator && !isAdmin) {
    throw new ApiError(403, "Not allowed to delete this comment");
  }

  await prisma.comment.delete({ where: { id: commentId } });
  const commentCount = await prisma.comment.count({ where: { postId } });
  return { id: commentId, postId, commentCount };
};
