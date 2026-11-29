import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import ApiError from "../utils/apiError.js";
import * as followService from "../services/follow.service.js";
import { getIO } from "../sockets/index.js";
import * as registry from "../sockets/registry.js";

// Ping the creator that someone just followed them, if they're connected. Best
// effort only — a socket failure must never fail the follow itself, which is
// already committed by the time we get here.
const notifyCreator = (creatorUserId, payload) => {
  try {
    const io = getIO();
    registry
      .getSocketsForUser(creatorUserId)
      .forEach((sid) => io.to(sid).emit("follow:new", payload));
  } catch {
    // socket.io not initialised (tests / API-only boot) — nothing to notify.
  }
};

// POST /follows/:creatorUserId — follow a creator (idempotent).
export const follow = asyncHandler(async (req, res) => {
  const result = await followService.followCreator({
    followerId: req.user.id,
    creatorUserId: req.params.creatorUserId,
  });

  // Only ping on a genuinely new follow, so a retried tap doesn't re-notify.
  if (result.created) {
    notifyCreator(req.params.creatorUserId, {
      followerId: req.user.id,
      followerName: req.user.name,
      followerCount: result.followerCount,
      at: new Date().toISOString(),
    });
  }

  return new ApiResponse(200, result, result.created ? "Followed" : "Already following").send(res);
});

// DELETE /follows/:creatorUserId — unfollow (idempotent).
export const unfollow = asyncHandler(async (req, res) => {
  const result = await followService.unfollowCreator({
    followerId: req.user.id,
    creatorUserId: req.params.creatorUserId,
  });
  return new ApiResponse(200, result, "Unfollowed").send(res);
});

// GET /follows/status/:creatorUserId — am I following, and how many followers?
export const status = asyncHandler(async (req, res) => {
  const result = await followService.getFollowState({
    viewerId: req.user.id,
    creatorUserId: req.params.creatorUserId,
  });
  return new ApiResponse(200, result, "Follow status").send(res);
});

// GET /follows/following — creators the signed-in user follows.
export const listFollowing = asyncHandler(async (req, res) => {
  const result = await followService.listFollowing({
    followerId: req.user.id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return new ApiResponse(200, result, "Following").send(res);
});

// GET /follows/ids — just the creator ids I follow. Cheap enough to call on
// app load so every Follow button in a list renders in the right state.
export const listFollowingIds = asyncHandler(async (req, res) => {
  const ids = await followService.followingIdsOf(req.user.id);
  return new ApiResponse(200, { creatorUserIds: ids }, "Following ids").send(res);
});

// GET /follows/followers — the signed-in creator's own followers.
export const listMyFollowers = asyncHandler(async (req, res) => {
  const result = await followService.listFollowers({
    creatorUserId: req.user.id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return new ApiResponse(200, result, "Followers").send(res);
});

// GET /follows/counts/:userId — public follower/following totals for a profile.
export const counts = asyncHandler(async (req, res) => {
  const result = await followService.getFollowCounts(req.params.userId);
  return new ApiResponse(200, result, "Follow counts").send(res);
});

// GET /follows/creator/:creatorUserId/followers — a creator's follower list.
// Restricted to the creator themselves and admins: a follower list is a list of
// real users, not a public directory.
export const listCreatorFollowers = asyncHandler(async (req, res) => {
  const { creatorUserId } = req.params;
  const isSelf = req.user.id === creatorUserId;
  const isAdmin = String(req.user.role).toUpperCase() === "ADMIN";
  if (!isSelf && !isAdmin) throw new ApiError(403, "Not allowed to view this follower list");

  const result = await followService.listFollowers({
    creatorUserId,
    page: req.query.page,
    limit: req.query.limit,
  });
  return new ApiResponse(200, result, "Followers").send(res);
});
