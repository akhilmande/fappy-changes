import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

// Load .env relative to this file, not the process cwd, so the server can be
// started from any directory (e.g. `node /home/ec2-user/backend/src/server.js`).
//
// This lives in its own module and is imported as a side effect *before* any
// module that reads process.env at import time (e.g. config/s3.js). ESM
// evaluates imports in order and before the importer's body runs, so loading
// env here — rather than in server.js's body — guarantees it happens first.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
