import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// backend/src/middlewares -> backend
const BACKEND_ROOT = path.resolve(__dirname, "../..");

/**
 * Where the built frontend lives changes per environment: locally it sits in
 * the sibling frontend/ workspace, but on aaPanel we usually deploy the backend
 * alone and drop dist next to it. Rather than hardcoding one path (and 404ing
 * every page load when it's wrong), probe the layouts we actually use.
 *
 * FRONTEND_DIST_PATH always wins, so a server with an unusual layout is one
 * env var away from working instead of a code change.
 */
const distCandidates = () => {
  const configured = process.env.FRONTEND_DIST_PATH?.trim();

  return [
    // Relative values resolve against the backend root, not the CWD, because
    // aaPanel's process manager doesn't guarantee which directory it starts in.
    configured && path.resolve(BACKEND_ROOT, configured),
    path.join(BACKEND_ROOT, "public"),
    path.join(BACKEND_ROOT, "dist"),
    path.resolve(BACKEND_ROOT, "../frontend/dist"),
  ].filter(Boolean);
};

// A directory without index.html can't serve the SPA, so treat it as absent.
const resolveDist = () =>
  distCandidates().find((dir) => fs.existsSync(path.join(dir, "index.html")));

/**
 * Serves the built frontend and rewrites unknown paths to index.html so
 * client-side routes (/live/:id, /admin, ...) survive a hard refresh.
 *
 * Returns a no-op router when no build is present, letting API-only deploys
 * boot normally instead of crashing on a missing directory.
 */
const serveFrontend = () => {
  const router = express.Router();
  const distPath = resolveDist();

  if (!distPath) {
    console.warn(
      `No frontend build found. Looked in:\n  ${distCandidates().join("\n  ")}\n` +
        `Run "npm run build" in frontend/, or set FRONTEND_DIST_PATH. Serving API only.`
    );
    return router;
  }

  console.log(`Serving frontend from ${distPath}`);

  // An /api/* path that reached here matched no route above it. Leave the
  // router so it hits the 404 handler, rather than answering a dead endpoint
  // with index.html -- which makes fetch() fail on "Unexpected token '<'".
  router.use((req, res, next) => {
    if (req.path.startsWith("/api/")) return next("router");
    next();
  });

  router.use(
    express.static(distPath, {
      // index.html is handled below so we can control its cache headers.
      index: false,
      setHeaders: (res, filePath) => {
        // Vite fingerprints asset filenames, so a given URL's bytes never
        // change; caching them forever avoids re-downloading the bundle.
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    })
  );

  // Only GET/HEAD can be a page navigation; a POST to a bad path is a 404.
  router.get(/.*/, (req, res, next) => {
    // index.html names the current asset bundle, so a cached copy would point
    // browsers at files the last deploy deleted.
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(distPath, "index.html"), (err) => {
      if (err) next();
    });
  });

  return router;
};

export default serveFrontend;
