import multer from "multer";
import ApiError from "../utils/apiError.js";

const ALLOWED_AVATAR_MIMETYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

const ALLOWED_MEDIA_MIMETYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/mov",
  "video/x-matroska",
  "video/ogg",
];
const MAX_MEDIA_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

// memoryStorage — file.buffer is passed directly to S3, no disk round-trip
const storage = multer.memoryStorage();

const AVATAR_EXT_OK = /\.(jpe?g|png|webp)$/i;
const MEDIA_EXT_OK = /\.(jpe?g|png|webp|mp4|webm|mov|quicktime|mkv|ogg)$/i;

function avatarFilter(_req, file, cb) {
  const mimeOk = ALLOWED_AVATAR_MIMETYPES.includes(file.mimetype);
  const emptyMime =
    !file.mimetype ||
    file.mimetype === "application/octet-stream" ||
    file.mimetype === "binary/octet-stream";
  const extOk = AVATAR_EXT_OK.test(file.originalname || "");
  if (mimeOk || (emptyMime && extOk)) cb(null, true);
  else cb(new ApiError(415, "Only JPEG, PNG, and WebP images are allowed"), false);
}

function mediaFilter(_req, file, cb) {
  const mimeOk = ALLOWED_MEDIA_MIMETYPES.includes(file.mimetype);
  const emptyMime =
    !file.mimetype ||
    file.mimetype === "application/octet-stream" ||
    file.mimetype === "binary/octet-stream";
  const extOk = MEDIA_EXT_OK.test(file.originalname || "");
  if (mimeOk || (emptyMime && extOk)) cb(null, true);
  else cb(new ApiError(415, "Only images (JPEG, PNG, WebP) and videos (MP4, WebM, MOV) are allowed"), false);
}

export const uploadAvatar = multer({ storage, fileFilter: avatarFilter, limits: { fileSize: MAX_AVATAR_SIZE } });

const mediaMulter = multer({ storage, fileFilter: mediaFilter, limits: { fileSize: MAX_MEDIA_FILE_SIZE } });

// Accepts either "media" or "file" field name for flexibility
export const uploadPostMedia = (req, res, next) => {
  mediaMulter.fields([
    { name: "media", maxCount: 1 },
    { name: "file", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return next(err);
    if (req.files) {
      req.file = req.files.media?.[0] || req.files.file?.[0] || null;
    }
    next();
  });
};

// Backwards-compatible uploadImage with .single() support
export const uploadImage = {
  single: (field = "media") => (req, res, next) => {
    uploadPostMedia(req, res, next);
  },
};

export function handleUploadError(err, _req, _res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") return next(new ApiError(413, "File too large. Maximum size is 100 MB"));
    return next(new ApiError(400, err.message));
  }
  next(err);
}
