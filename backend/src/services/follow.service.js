import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import storage from "../utils/storage/s3.storage.js";
import { getAliveOnlineSet } from "./availability.service.js";

// Following is the FREE relationship between a viewer and a creator. It is
// deliberately independent of the paid platform Subscription: following a
// creator never unlocks premium media (that's still `isSubscribed`), it only
// drives the Following feed, the follower counters, and creator-side pings.
//
// One row per (follower, creator) — the unique constraint IS the idempotency
// guard, so following twice is a no-op instead of a duplicate or an error.

// Guard: the target must exist, must be a creator with a finished profile, and
// must not be the follower themselves. Returns the creator's user id.
const assertFollowableCreator = async (followerId, creatorUserId) => {
  if (followerId === creatorUserId) {
    throw new ApiError(400, "You can't follow yourself");
  }

  const creator = await prisma.user.findUnique({
    where: { id: creatorUserId },
    select: {
      id: true,
      role: true,
      status: true,
      creatorProfile: { select: { isOnboarded: true } },
    },
  });

  if (!creator || creator.role !== "CREATOR" || !creator.creatorProfile?.isOnboarded) {
    throw new ApiError(404, "Creator not found");
  }
  if (creator.status && creator.status !== "ACTIVE") {
    throw new ApiError(403, "This creator is not available");
  }
  return creator.id;
};

// The counters the UI shows after any follow/unfollow. Read AFTER the write so
// two people following at once can't report a stale number back to either.
const followStateOf = async (creatorUserId, viewerId) => {
  const [followerCount, mine] = await Promise.all([
    prisma.follow.count({ where: { creatorId: creatorUserId } }),
    viewerId
      ? prisma.follow.findUnique({
          where: { followerId_creatorId: { followerId: viewerId, creatorId: creatorUserId } },
          select: { createdAt: true },
        })
      : null,
  ]);

  return {
    creatorUserId,
    followerCount,
    following: !!mine,
    followedAt: mine?.createdAt ?? null,
  };
};

// Follow a creator. Idempotent — a repeat tap returns the same state.
// `created` tells the caller whether this was a NEW follow, so notifications
// only fire the first time.
export const followCreator = async ({ followerId, creatorUserId }) => {
  await assertFollowableCreator(followerId, creatorUserId);

  const existing = await prisma.follow.findUnique({
    where: { followerId_creatorId: { followerId, creatorId: creatorUserId } },
    select: { id: true },
  });

  if (!existing) {
    // Race-safe: a concurrent duplicate hits the unique index (P2002), which is
    // exactly the state we wanted anyway.
    await prisma.follow
      .create({ data: { followerId, creatorId: creatorUserId } })
      .catch((err) => {
        if (err.code !== "P2002") throw err;
      });
  }

  const state = await followStateOf(creatorUserId, followerId);
  return { ...state, created: !existing };
};

// Unfollow. Also idempotent — unfollowing someone you never followed succeeds
// quietly rather than 404ing a user whose UI was one tap out of date.
export const unfollowCreator = async ({ followerId, creatorUserId }) => {
  await prisma.follow.deleteMany({ where: { followerId, creatorId: creatorUserId } });
  return followStateOf(creatorUserId, followerId);
};

// Follow state for one creator, as seen by `viewerId` (may be undefined).
export const getFollowState = async ({ viewerId, creatorUserId }) =>
  followStateOf(creatorUserId, viewerId);

// Follower / following totals for any user — the numbers on a profile header.
export const getFollowCounts = async (userId) => {
  const [followers, following] = await Promise.all([
    prisma.follow.count({ where: { creatorId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
  ]);
  return { followers, following };
};

// Which of these creators does the viewer already follow? One query per page —
// the same bulk pattern as post likes, so lists never go N+1.
export const followedCreatorIds = async (viewerId, creatorUserIds) => {
  if (!viewerId || !creatorUserIds?.length) return new Set();
  const rows = await prisma.follow.findMany({
    where: { followerId: viewerId, creatorId: { in: [...new Set(creatorUserIds)] } },
    select: { creatorId: true },
  });
  return new Set(rows.map((r) => r.creatorId));
};

// Every creator id the viewer follows. Used to scope the "Following" feed; the
// caller passes the result straight into a `creatorId: { in: [...] }` filter.
export const followingIdsOf = async (viewerId) => {
  if (!viewerId) return [];
  const rows = await prisma.follow.findMany({
    where: { followerId: viewerId },
    select: { creatorId: true },
  });
  return rows.map((r) => r.creatorId);
};

// The creators a viewer follows, newest-follow-first, shaped like the creator
// cards elsewhere in the app (profile + live online flag) so the Following page
// can reuse CreatorListCard as-is.
export const listFollowing = async ({ followerId, page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;
  const where = { followerId };

  const [total, rows, onlineSet] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        createdAt: true,
        creator: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            creatorProfile: {
              select: {
                id: true,
                bio: true,
                ratePerMinute: true,
                audioRatePerMinute: true,
                profilePicture: true,
                country: true,
                gender: true,
                dateOfBirth: true,
              },
            },
          },
        },
      },
    }),
    getAliveOnlineSet().catch(() => new Set()),
  ]);

  const creators = await Promise.all(
    rows.map(async (row) => {
      const profile = row.creator.creatorProfile;
      return {
        // Shaped like the public creator profile so the existing cards work.
        userId: row.creator.id,
        user: { id: row.creator.id, name: row.creator.name },
        bio: profile?.bio ?? "",
        ratePerMinute: profile?.ratePerMinute ?? null,
        audioRatePerMinute: profile?.audioRatePerMinute ?? null,
        country: profile?.country ?? null,
        gender: profile?.gender ?? null,
        dateOfBirth: profile?.dateOfBirth ?? null,
        profilePicture: await storage.resolvePictureRef(
          profile?.profilePicture || row.creator.avatarUrl,
        ),
        isOnline: onlineSet.has(row.creator.id),
        following: true,
        followedAt: row.createdAt,
      };
    }),
  );

  return { total, page, limit, totalPages: Math.ceil(total / limit), creators };
};

// A creator's followers, newest first. Creators see their own list (who's
// backing them); nobody else can read it — enforced in the controller.
export const listFollowers = async ({ creatorUserId, page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;
  const where = { creatorId: creatorUserId };

  const [total, rows] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        createdAt: true,
        follower: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            viewerProfile: { select: { displayName: true, avatar: true, country: true } },
          },
        },
      },
    }),
  ]);

  const followers = await Promise.all(
    rows.map(async (row) => ({
      userId: row.follower.id,
      name: row.follower.viewerProfile?.displayName || row.follower.name,
      country: row.follower.viewerProfile?.country ?? null,
      avatarUrl: await storage.resolvePictureRef(
        row.follower.viewerProfile?.avatar || row.follower.avatarUrl,
      ),
      followedAt: row.createdAt,
    })),
  );

  return { total, page, limit, totalPages: Math.ceil(total / limit), followers };
};
