import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import storage from "../utils/storage/s3.storage.js";
import ApiError from "../utils/apiError.js";

const PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
};

// Resolves the stored S3 key to a short-lived presigned URL before sending
// to the client. Safe to call with null avatarUrl (returns null).
export async function toPublicUser(user) {
  if (!user) return null;
  return { ...user, avatarUrl: await storage.getViewUrl(user.avatarUrl) };
}

export const findPublicById = async (id) => {
  const user = await prisma.user.findUnique({ where: { id }, select: PUBLIC_FIELDS });
  return toPublicUser(user);
};

export const findPublicByEmail = async (email) => {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: PUBLIC_FIELDS,
  });
  return toPublicUser(user);
};

export const findWithPasswordByEmail = (email) =>
  prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
  });

export const createUser = async ({ name, email, password, role = "VIEWER" }) => {
  const hashed = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashed,
      role,
    },
    select: PUBLIC_FIELDS,
  });
  return toPublicUser(user);
};

export const updateUser = async (userId, partialData) => {
  const data = {};
  if (partialData.name !== undefined) data.name = partialData.name.trim();
  if (partialData.email !== undefined) data.email = partialData.email.toLowerCase().trim();
  if (partialData.password !== undefined) {
    data.password = await bcrypt.hash(partialData.password, 12);
  }

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "No updatable fields provided");
  }

  if (data.email) {
    const existing = await prisma.user.findFirst({
      where: { email: data.email, NOT: { id: userId } },
    });
    if (existing) throw new ApiError(400, "Email already in use");
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: PUBLIC_FIELDS,
  });
  return toPublicUser(user);
};

export const verifyPassword = (plain, hashed) => bcrypt.compare(plain, hashed);

export const updateAvatar = async (userId, file) => {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });

  // Upload new file first — if DB write fails we can roll back
  const newKey = await storage.save(file);

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: newKey },
      select: PUBLIC_FIELDS,
    });

    // Keep viewer/creator profile images aligned with the account avatar (same S3 key).
    await prisma.viewerProfile.updateMany({
      where: { userId },
      data: { avatar: newKey },
    });
    await prisma.creatorProfile.updateMany({
      where: { userId },
      data: { profilePicture: newKey },
    });

    // Delete the old object only after DB commit succeeds
    await storage.remove(existing.avatarUrl);
    return toPublicUser(updated);
  } catch (err) {
    // DB failed — remove the newly uploaded object so we don't orphan it
    await storage.remove(newKey);
    throw err;
  }
};
