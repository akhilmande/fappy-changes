export const POST_MEDIA_MAX_BYTES = 100 * 1024 * 1024; // 100 MB for videos/images
export const POST_IMAGE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB for photos

export const ALLOWED_MEDIA_ACCEPT =
  "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,video/mov";

const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_VIDEO_MIMES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/mov",
  "video/x-matroska",
  "video/ogg",
];

const ALLOWED_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp)$/i;
const ALLOWED_VIDEO_EXT_REGEX = /\.(mp4|webm|mov|quicktime|mkv|ogg)$/i;

/**
 * Checks if a file is a video by MIME or extension.
 * @param {File} file
 * @returns {boolean}
 */
export function isVideoFile(file) {
  if (!file) return false;
  if (file.type && (file.type.startsWith("video/") || ALLOWED_VIDEO_MIMES.includes(file.type))) {
    return true;
  }
  return ALLOWED_VIDEO_EXT_REGEX.test(file.name || "");
}

/**
 * Validates selected file for post media attachment (image or video).
 * @param {File | null | undefined} file
 * @returns {string | null} Error message if invalid, or null if valid.
 */
export function validatePostMedia(file) {
  if (!file || !(file instanceof File)) {
    return "Please select a valid image or video file.";
  }

  const isVideo = isVideoFile(file);
  const isImage =
    ALLOWED_IMAGE_MIMES.includes(file.type) ||
    file.type?.startsWith("image/") ||
    ALLOWED_IMAGE_EXT_REGEX.test(file.name || "");

  if (!isVideo && !isImage) {
    return "Unsupported file format. Please upload a photo (JPEG, PNG, WebP) or video (MP4, WebM, MOV).";
  }

  if (file.size > POST_MEDIA_MAX_BYTES) {
    return `File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum size is 100 MB.`;
  }

  return null;
}
