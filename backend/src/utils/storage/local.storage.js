import fs from "fs/promises";
import path from "path";

// Interface contract (same shape S3 adapter will implement):
//   save(file)      → returns public URL string
//   remove(fileUrl) → deletes the file, returns void

const UPLOADS_BASE = path.resolve("uploads");

const localStorageAdapter = {
  save(file) {
    // multer already wrote the file to disk; we just return the public URL
    const relativePath = path.relative(UPLOADS_BASE, file.path).replace(/\\/g, "/");
    return `/uploads/${relativePath}`;
  },

  async remove(fileUrl) {
    if (!fileUrl) return;
    // Convert public URL back to an absolute disk path
    const relativePart = fileUrl.replace(/^\/uploads\//, "");
    const absolutePath = path.join(UPLOADS_BASE, relativePart);
    try {
      await fs.unlink(absolutePath);
    } catch {
      // File already gone — not an error worth surfacing
    }
  },
};

export default localStorageAdapter;
