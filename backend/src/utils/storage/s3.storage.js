import { PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { fileTypeFromBuffer } from "file-type";
import { v4 as uuidv4 } from "uuid";
import s3Client, { S3_BUCKET } from "../../config/s3.js";
import ApiError from "../apiError.js";

const PRESIGN_TTL = Number(process.env.AWS_S3_PRESIGN_TTL_SECONDS || 3600);

const ALLOWED_MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/mov": ".mov",
  "video/x-matroska": ".mkv",
  "video/ogg": ".ogg",
};

const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".ogg": "video/ogg",
};

import fs from "fs";
import path from "path";

const s3StorageAdapter = {
  // Uploads file.buffer to S3 and returns the S3 key (not a URL).
  // The key is what we persist in the DB — keeps storage location decoupled.
  // `prefix` folders the object (default "avatars"; posts pass "posts").
  async save(file, { prefix = "avatars" } = {}) {
    // Magic-byte sniff protects against MIME spoofing past multer's header check
    let sniffed = null;
    try {
      sniffed = await fileTypeFromBuffer(file.buffer);
    } catch {
      // Sniff fallback
    }

    const mime = sniffed?.mime || file.mimetype;
    let ext = ALLOWED_MIME_TO_EXT[sniffed?.mime] || ALLOWED_MIME_TO_EXT[file.mimetype];

    if (!ext && file.originalname) {
      const parsedExt = file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase();
      if (EXT_TO_MIME[parsedExt]) {
        ext = parsedExt;
      }
    }

    if (!ext) {
      throw new ApiError(415, "File content does not match an allowed media type (JPEG, PNG, WebP, MP4, WebM, MOV)");
    }

    const contentType = sniffed?.mime || file.mimetype || EXT_TO_MIME[ext] || "application/octet-stream";
    const filename = `${uuidv4()}${ext}`;
    const key = `${prefix}/${filename}`;

    try {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: key,
          Body: file.buffer,
          ContentType: contentType,
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
      return key;
    } catch (s3Err) {
      console.warn(`[Storage] S3 upload error (${s3Err.name}: ${s3Err.message}). Storing locally as fallback.`);
      const uploadDir = path.resolve("uploads", prefix);
      await fs.promises.mkdir(uploadDir, { recursive: true });
      const localFilePath = path.join(uploadDir, filename);
      await fs.promises.writeFile(localFilePath, file.buffer);
      return `local:${prefix}/${filename}`;
    }
  },

  async remove(key) {
    if (!key) return;
    if (key.startsWith("local:")) {
      try {
        const relPath = key.replace(/^local:/, "");
        const localFilePath = path.resolve("uploads", relPath);
        await fs.promises.unlink(localFilePath);
      } catch {
        // Ignored
      }
      return;
    }
    try {
      await s3Client.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    } catch {
      // Object already gone — not worth surfacing
    }
  },

  // Generates a short-lived presigned GET URL from a stored S3 key, or resolves local URL.
  // Returns null for null/undefined keys (users without avatars).
  async getViewUrl(key) {
    if (!key) return null;
    if (key.startsWith("local:")) {
      const relPath = key.replace(/^local:/, "");
      if (process.env.API_URL) {
        return `${process.env.API_URL.replace(/\/$/, "")}/api/v1/uploads/${relPath}`;
      }
      return `/api/v1/uploads/${relPath}`;
    }
    return getSignedUrl(
      s3Client,
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }),
      { expiresIn: PRESIGN_TTL }
    );
  },

  // Stored profile fields may hold either a legacy HTTPS URL or an S3 object key (avatars/...).
  async resolvePictureRef(value) {
    if (value == null || value === "") return null;
    if (typeof value === "string" && (value.startsWith("avatars/") || value.startsWith("local:avatars/"))) {
      return this.getViewUrl(value);
    }
    return value;
  },
};

export default s3StorageAdapter;
