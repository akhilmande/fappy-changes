import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import authRoutes from "./routes/authRoutes.js";
import agoraRoutes from "./routes/agora.routes.js";
import healthRoutes from "./routes/health.routes.js";
import creatorRoutes from "./routes/creator.routes.js";
import viewerRoutes from "./routes/viewer.routes.js";
import availabilityRoutes from "./routes/availability.routes.js";
import callsRoutes from "./routes/calls.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import userRoutes from "./routes/user.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import giftRoutes from "./routes/gift.routes.js";
// TEMP: Payment gateway commented out for now
// import paymentRoutes from "./routes/payment.routes.js";
import subscriptionRoutes from "./routes/subscription.routes.js";
import postRoutes from "./routes/post.routes.js";
import followRoutes from "./routes/follow.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import requestIdMiddleware from "./middlewares/requestId.middleware.js";
import serveFrontend from "./middlewares/serveFrontend.middleware.js";
import path from "path";
import ApiResponse from "./utils/apiResponse.js";

const app = express();

// helmet's default CSP is too strict for this app: it blocks S3 avatar images
// (img-src 'self' data:) and Agora RTC, which needs to reach its gateways over
// https/wss and spawns media workers from blob: URLs. Relax just those
// directives; keep every other helmet protection at its secure default.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        // S3 presigned avatar URLs (https) + local upload previews (blob/data) + local dev.
        "img-src": ["'self'", "data:", "blob:", "https:", "http:"],
        // Our API/socket.io + Agora signaling and edge nodes (https + wss).
        // The default `connect-src 'self'` silently breaks calls/streams.
        "connect-src": ["'self'", "https:", "wss:", "http:"],
        // Agora's Web SDK creates workers from blob: URLs for media processing.
        "worker-src": ["'self'", "blob:"],
        // Rendered audio/video MediaStreams, blob previews, and S3 / remote video URLs.
        "media-src": ["'self'", "blob:", "data:", "https:", "http:"],
      },
    },
  })
);
app.use(requestIdMiddleware);

app.use(
  cors({
    origin: true, // Allows any origin dynamically, keeping credentials: true working
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
  })
);

const API_BASE = "/api/v1";

app.use("/uploads", express.static(path.resolve("uploads")));
app.use(`${API_BASE}/uploads`, express.static(path.resolve("uploads")));

// Capture the raw request buffer on the way through the body parsers so the
// payment webhook can verify the gateway's HMAC signature over the exact bytes
// that were sent (a re-serialized JSON object would not match the signature).
const captureRawBody = (req, res, buf) => {
  req.rawBody = buf;
};

app.use(express.json({ limit: "10kb", verify: captureRawBody }));
app.use(express.urlencoded({ extended: true, verify: captureRawBody }));

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

app.use(`${API_BASE}/health`, healthRoutes);
app.use(`${API_BASE}/auth`, authRoutes);
app.use(`${API_BASE}/agora`, agoraRoutes);
app.use(`${API_BASE}/creator`, creatorRoutes);
app.use(`${API_BASE}/viewer`, viewerRoutes);
app.use(`${API_BASE}/availability`, availabilityRoutes);
app.use(`${API_BASE}/calls`, callsRoutes);
app.use(`${API_BASE}/chat`, chatRoutes);
app.use(`${API_BASE}/users`, userRoutes);
app.use(`${API_BASE}/wallet`, walletRoutes);
app.use(`${API_BASE}/gifts`, giftRoutes);
// TEMP: Payment gateway commented out for now
// app.use(`${API_BASE}/payments`, paymentRoutes);
app.use(`${API_BASE}/subscription`, subscriptionRoutes);
app.use(`${API_BASE}/posts`, postRoutes);
app.use(`${API_BASE}/follows`, followRoutes);
app.use(`${API_BASE}/settings`, settingsRoutes);
app.use(`${API_BASE}/admin`, adminRoutes);

// Serve the built frontend for all non-API routes (no-ops if no build exists).
// Mounted after the API so /api/* always wins over the SPA fallback.
app.use(serveFrontend());

app.use((req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
});

app.use(errorMiddleware);

export default app;
