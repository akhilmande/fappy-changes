import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import storage from "../utils/storage/s3.storage.js";

const DEFAULT_VIEWER_AVATAR =
  "https://ui-avatars.com/api/?name=Fan&size=128&background=8d5bff&color=fff";

async function attachResolvedAvatar(profile) {
  if (!profile) return null;
  return {
    ...profile,
    avatar: await storage.resolvePictureRef(profile.avatar),
  };
}

const PROFILE_FIELDS = {
  id: true,
  userId: true,
  displayName: true,
  avatar: true,
  bio: true,
  dateOfBirth: true,
  country: true,
  genderPreference: true,
  latitude: true,
  longitude: true,
  isOnboarded: true,
  createdAt: true,
  updatedAt: true,
};

export const createViewerProfile = async (userId, data) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, avatarUrl: true, viewerProfile: { select: { id: true } } },
  });

  if (!user) throw new ApiError(404, "User not found");
  if (user.role !== "VIEWER") {
    throw new ApiError(403, "Only viewers can onboard a viewer profile");
  }
  if (user.viewerProfile) {
    throw new ApiError(409, "Viewer profile already exists");
  }

  const trimmedAvatar = typeof data.avatar === "string" ? data.avatar.trim() : "";
  const avatar = trimmedAvatar || user.avatarUrl || DEFAULT_VIEWER_AVATAR;

  const created = await prisma.viewerProfile.create({
    data: {
      userId,
      displayName: data.displayName.trim(),
      avatar,
      bio: data.bio?.trim() ?? null,
      dateOfBirth: new Date(data.dateOfBirth),
      country: data.country.trim(),
      genderPreference: data.genderPreference ?? null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      isOnboarded: true,
    },
    select: PROFILE_FIELDS,
  });
  return attachResolvedAvatar(created);
};

export const getViewerProfileByUserId = async (userId) => {
  const profile = await prisma.viewerProfile.findUnique({
    where: { userId },
    select: PROFILE_FIELDS,
  });

  if (!profile) throw new ApiError(404, "Viewer profile not found");
  return attachResolvedAvatar(profile);
};

export const updateViewerProfile = async (userId, partialData) => {
  const existing = await prisma.viewerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!existing) throw new ApiError(404, "Viewer profile not found");

  const data = {};
  if (partialData.displayName !== undefined) data.displayName = partialData.displayName.trim();
  if (partialData.avatar !== undefined) data.avatar = partialData.avatar.trim();
  if (partialData.bio !== undefined) data.bio = partialData.bio === null ? null : partialData.bio.trim();
  if (partialData.country !== undefined) data.country = partialData.country.trim();
  if (partialData.genderPreference !== undefined) data.genderPreference = partialData.genderPreference;
  if (partialData.latitude !== undefined) data.latitude = partialData.latitude;
  if (partialData.longitude !== undefined) data.longitude = partialData.longitude;

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "No updatable fields provided");
  }

  const updated = await prisma.viewerProfile.update({
    where: { userId },
    data,
    select: PROFILE_FIELDS,
  });
  return attachResolvedAvatar(updated);
};
