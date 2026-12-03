import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import storage from "../utils/storage/s3.storage.js";
import { haversineKm, hasCoords } from "../utils/geo.js";
import {
  getAliveOnlineSet,
  getOnlineStatusMap,
  isCreatorOnline,
} from "./availability.service.js";
import { getFollowState, followedCreatorIds } from "./follow.service.js";

// The requesting user may be a viewer or another creator — pull coordinates
// from whichever profile actually has them so we can measure distance.
const getRequesterCoords = async (requesterId) => {
  if (!requesterId) return null;
  const [viewer, creator] = await Promise.all([
    prisma.viewerProfile.findUnique({
      where: { userId: requesterId },
      select: { latitude: true, longitude: true },
    }),
    prisma.creatorProfile.findUnique({
      where: { userId: requesterId },
      select: { latitude: true, longitude: true },
    }),
  ]);
  if (viewer && hasCoords(viewer.latitude, viewer.longitude)) return viewer;
  if (creator && hasCoords(creator.latitude, creator.longitude)) return creator;
  return null;
};

const DEFAULT_CREATOR_PICTURE =
  "https://ui-avatars.com/api/?name=Creator&size=128&background=8d5bff&color=fff";

async function attachResolvedProfilePicture(profile) {
  if (!profile) return null;
  return {
    ...profile,
    profilePicture: await storage.resolvePictureRef(profile.profilePicture),
  };
}

const PROFILE_FIELDS = {
  id: true,
  userId: true,
  bio: true,
  ratePerMinute: true,
  audioRatePerMinute: true,
  streamRatePerMinute: true,
  chatRatePerMinute: true,
  profilePicture: true,
  dateOfBirth: true,
  country: true,
  gender: true,
  latitude: true,
  longitude: true,
  isOnboarded: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true } },
};

const PUBLIC_PROFILE_FIELDS = {
  id: true,
  userId: true,
  bio: true,
  ratePerMinute: true,
  audioRatePerMinute: true,
  streamRatePerMinute: true,
  chatRatePerMinute: true,
  profilePicture: true,
  country: true,
  gender: true,
  dateOfBirth: true,
  createdAt: true,
  user: { select: { id: true, name: true, role: true } },
};

export const createCreatorProfile = async (userId, data) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, avatarUrl: true, creatorProfile: { select: { id: true } } },
  });

  if (!user) throw new ApiError(404, "User not found");
  if (user.role !== "CREATOR") {
    throw new ApiError(403, "Only creators can onboard a creator profile");
  }
  if (user.creatorProfile) {
    throw new ApiError(409, "Creator profile already exists");
  }

  const trimmedPicture =
    typeof data.profilePicture === "string" ? data.profilePicture.trim() : "";
  const profilePicture = trimmedPicture || user.avatarUrl || DEFAULT_CREATOR_PICTURE;

  const created = await prisma.creatorProfile.create({
    data: {
      userId,
      bio: data.bio.trim(),
      ratePerMinute: data.ratePerMinute,
      profilePicture,
      dateOfBirth: new Date(data.dateOfBirth),
      country: data.country.trim(),
      gender: data.gender,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      isOnboarded: true,
    },
    select: PROFILE_FIELDS,
  });
  return attachResolvedProfilePicture(created);
};

export const getCreatorProfileByUserId = async (userId) => {
  const profile = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: PROFILE_FIELDS,
  });

  if (!profile) throw new ApiError(404, "Creator profile not found");
  return attachResolvedProfilePicture(profile);
};

export const updateCreatorProfile = async (userId, partialData) => {
  const existing = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!existing) throw new ApiError(404, "Creator profile not found");

  const data = {};
  if (partialData.bio !== undefined) data.bio = partialData.bio.trim();
  if (partialData.ratePerMinute !== undefined) data.ratePerMinute = partialData.ratePerMinute;
  if (partialData.audioRatePerMinute !== undefined) data.audioRatePerMinute = partialData.audioRatePerMinute;
  if (partialData.streamRatePerMinute !== undefined) data.streamRatePerMinute = partialData.streamRatePerMinute;
  if (partialData.chatRatePerMinute !== undefined) data.chatRatePerMinute = partialData.chatRatePerMinute;
  if (partialData.profilePicture !== undefined) data.profilePicture = partialData.profilePicture.trim();
  if (partialData.country !== undefined) data.country = partialData.country.trim();
  if (partialData.gender !== undefined) data.gender = partialData.gender;
  if (partialData.latitude !== undefined) data.latitude = partialData.latitude;
  if (partialData.longitude !== undefined) data.longitude = partialData.longitude;

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "No updatable fields provided");
  }

  const updated = await prisma.creatorProfile.update({
    where: { userId },
    data,
    select: PROFILE_FIELDS,
  });
  return attachResolvedProfilePicture(updated);
};

export const listCreators = async ({ page = 1, limit = 20, onboarded, requesterId } = {}) => {
  const where = onboarded === undefined ? {} : { isOnboarded: onboarded };
  const skip = (page - 1) * limit;

  const [total, creators, onlineStatusMap] = await Promise.all([
    prisma.creatorProfile.count({ where }),
    prisma.creatorProfile.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: PUBLIC_PROFILE_FIELDS,
    }),
    getOnlineStatusMap(),
  ]);

  // Follower counts for this page only — one grouped query, not one per card.
  const userIds = creators.map((c) => c.userId);
  const [followerRows, followedSet] = await Promise.all([
    userIds.length
      ? prisma.follow.groupBy({
        by: ["creatorId"],
        where: { creatorId: { in: userIds } },
        _count: { _all: true },
      })
      : [],
    followedCreatorIds(requesterId, userIds),
  ]);
  const followerCounts = new Map(followerRows.map((r) => [r.creatorId, r._count._all]));

  const decorated = await Promise.all(
    creators.map(async (c) => ({
      ...(await attachResolvedProfilePicture(c)),
      isOnline: onlineStatusMap.has(c.userId),
      status: onlineStatusMap.get(c.userId) ?? "offline",
      followerCount: followerCounts.get(c.userId) ?? 0,
      // Only meaningful for a signed-in requester; false for anonymous listing.
      following: followedSet.has(c.userId),
    }))
  );

  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    creators: decorated,
  };
};

// The most-followed creators, for the public landing page. Deliberately
// unauthenticated and deliberately SLIM: it returns only what a marquee card
// needs (name, picture, bio, headline rate, follower count, online dot) rather
// than the full public profile — this is the one creator endpoint anonymous
// visitors hit, so it exposes as little as it can get away with.
//
// Ranking is by follower count, but the list is BACKFILLED with recent
// creators when not enough of them have followers yet. A brand-new platform
// has zero follows, and an empty "Top creators" strip on the front page looks
// broken; showing real creators in follower order — then whoever else exists —
// degrades gracefully from launch day to a busy platform.
export const listTopCreators = async ({ limit = 10 } = {}) => {
  const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);

  // Over-fetch: some of the most-followed accounts may since have been banned
  // or never finished onboarding, and those get filtered out below.
  const ranked = await prisma.follow.groupBy({
    by: ["creatorId"],
    _count: { creatorId: true },
    orderBy: { _count: { creatorId: "desc" } },
    take: take * 3,
  });
  const followerCounts = new Map(ranked.map((r) => [r.creatorId, r._count.creatorId]));

  // Only ever surface creators who finished onboarding and whose account is in
  // good standing — the front page must not advertise a suspended creator.
  const visible = {
    isOnboarded: true,
    approvalStatus: "APPROVED",
    user: { status: "ACTIVE" },
  };

  const rankedIds = ranked.map((r) => r.creatorId);
  const followed = rankedIds.length
    ? await prisma.creatorProfile.findMany({
      where: { ...visible, userId: { in: rankedIds } },
      select: PUBLIC_PROFILE_FIELDS,
    })
    : [];

  // findMany ignores the ranking, so restore it here.
  followed.sort(
    (a, b) => (followerCounts.get(b.userId) ?? 0) - (followerCounts.get(a.userId) ?? 0),
  );

  let selected = followed.slice(0, take);

  if (selected.length < take) {
    const backfill = await prisma.creatorProfile.findMany({
      where: { ...visible, userId: { notIn: selected.map((c) => c.userId) } },
      orderBy: { createdAt: "desc" },
      take: take - selected.length,
      select: PUBLIC_PROFILE_FIELDS,
    });
    selected = [...selected, ...backfill];
  }

  const onlineSet = await getAliveOnlineSet();

  return Promise.all(
    selected.map(async (c) => ({
      userId: c.userId,
      name: c.user?.name ?? null,
      bio: c.bio,
      country: c.country,
      ratePerMinute: c.ratePerMinute,
      profilePicture: await storage.resolvePictureRef(c.profilePicture),
      followerCount: followerCounts.get(c.userId) ?? 0,
      isOnline: onlineSet.has(c.userId),
    })),
  );
};

export const countCreators = async () => {
  const [total, onboarded] = await Promise.all([
    prisma.creatorProfile.count(),
    prisma.creatorProfile.count({ where: { isOnboarded: true } }),
  ]);
  return { total, onboarded };
};

export const getCreatorRates = async (userId) => {
  const profile = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: {
      ratePerMinute: true,
      audioRatePerMinute: true,
      streamRatePerMinute: true,
      chatRatePerMinute: true,
    },
  });

  if (!profile) throw new ApiError(404, "Creator profile not found");
  return profile;
};

export const updateCreatorRates = async (userId, rates) => {
  const existing = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!existing) throw new ApiError(404, "Creator profile not found");

  const data = {};
  if (rates.ratePerMinute !== undefined) data.ratePerMinute = rates.ratePerMinute;
  if (rates.audioRatePerMinute !== undefined) data.audioRatePerMinute = rates.audioRatePerMinute;
  if (rates.streamRatePerMinute !== undefined) data.streamRatePerMinute = rates.streamRatePerMinute;
  if (rates.chatRatePerMinute !== undefined) data.chatRatePerMinute = rates.chatRatePerMinute;

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "No rate fields provided");
  }

  return prisma.creatorProfile.update({
    where: { userId },
    data,
    select: {
      ratePerMinute: true,
      audioRatePerMinute: true,
      streamRatePerMinute: true,
      chatRatePerMinute: true,
      updatedAt: true,
    },
  });
};

export const getPublicCreatorProfile = async (userId, requesterId) => {
  const [profile, status, follow] = await Promise.all([
    prisma.creatorProfile.findUnique({
      where: { userId },
      // latitude/longitude are selected for the distance calc only and stripped
      // from the response below — we never expose exact coordinates.
      select: { ...PUBLIC_PROFILE_FIELDS, isOnboarded: true, latitude: true, longitude: true },
    }),
    isCreatorOnline(userId),
    // Follower count + "am I following?" so the header renders in one round-trip.
    getFollowState({ viewerId: requesterId, creatorUserId: userId }),
  ]);

  if (!profile || !profile.isOnboarded) {
    throw new ApiError(404, "Creator profile not found");
  }

  // Distance from the requesting user to this creator (km), when both have
  // coordinates and the requester isn't the creator themselves.
  let distanceKm = null;
  if (requesterId && requesterId !== userId && hasCoords(profile.latitude, profile.longitude)) {
    const requester = await getRequesterCoords(requesterId);
    if (requester) {
      distanceKm =
        Math.round(
          haversineKm(requester.latitude, requester.longitude, profile.latitude, profile.longitude) * 10
        ) / 10;
    }
  }

  const { isOnboarded: _isOnboarded, latitude: _lat, longitude: _lng, ...publicProfile } = profile;
  const resolved = await attachResolvedProfilePicture(publicProfile);
  return {
    ...resolved,
    isOnline: status.isOnline,
    status: status.status,
    lastSeen: status.lastSeen,
    distanceKm,
    followerCount: follow.followerCount,
    following: follow.following,
  };
};
