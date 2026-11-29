export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** MIME types allowed by PATCH /users/me/avatar (server also sniffs magic bytes). */
export const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";

/** When the browser sends an empty MIME (common on mobile), infer from filename. */
const allowedExtPattern = /\.(jpe?g|png|webp)$/i;

/**
 * @param {File | null | undefined} file
 * @returns {string | null} Error message, or null if valid.
 */
export function validateAvatarFile(file) {
  if (!file || !(file instanceof File)) return "Please choose an image.";
  if (file.size > AVATAR_MAX_BYTES) return "Image must be 2 MB or smaller.";
  const allowedMime = ["image/jpeg", "image/png", "image/webp"];
  if (!file.type || file.type === "application/octet-stream") {
    if (!allowedExtPattern.test(file.name || "")) {
      return "Use a JPEG, PNG, or WebP image.";
    }
  } else if (!allowedMime.includes(file.type)) {
    return "Use a JPEG, PNG, or WebP image.";
  }
  return null;
}
