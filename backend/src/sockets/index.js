import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import * as userService from "../services/user.service.js";
import { attachHandlers } from "./handlers.js";

let ioInstance = null;

const parseConfiguredOrigins = () =>
  (process.env.CLIENT_URL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

// Dev tunnel origins. Matches ngrok free tunnels (*.ngrok-free.app/.dev),
// ngrok reserved domains (*.ngrok.app / *.ngrok.io), and Cloudflare quick
// tunnels (*.trycloudflare.com) — the frontend is sometimes served through the
// latter (see VITE_NGROK_URL in frontend/.env.local), and without this the
// socket.io handshake from a phone on that origin is rejected, killing call
// signaling entirely.
const TUNNEL_ORIGIN_REGEX =
  /^https:\/\/[a-z0-9-]+\.(ngrok-free\.(app|dev)|ngrok\.(app|io)|trycloudflare\.com)$/i;

const isOriginAllowed = (origin, configuredOrigins) => {
  if (!origin) return true;
  if (configuredOrigins.includes(origin)) return true;
  if (process.env.NODE_ENV === "development" && TUNNEL_ORIGIN_REGEX.test(origin)) return true;
  return false;
};

// Initialise socket.io and attach it to the existing HTTP server. Call once
// from server.js after the http server is created but before .listen().
export const initSocket = (httpServer) => {
  if (ioInstance) return ioInstance;
  const configuredOrigins = parseConfiguredOrigins();

  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, configuredOrigins)) return callback(null, true);
        return callback(new Error(`Socket origin not allowed: ${origin || "unknown"}`));
      },
      credentials: true,
    },
    // Path defaults to /socket.io — match on the client.
    serveClient: false,
  });

  // JWT handshake auth. Client passes the token via:
  //   io(url, { auth: { token } })
  // We verify with the same secret as the REST middleware so a single login
  // is enough for both transports.
  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

      if (!token) return next(new Error("auth_required"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await userService.findPublicById(decoded.id);
      if (!user) return next(new Error("user_not_found"));

      socket.data.user = user;
      next();
    } catch (err) {
      next(new Error("invalid_token"));
    }
  });

  ioInstance.on("connection", (socket) => {
    if (process.env.NODE_ENV === "development") {
      console.log(`[socket] connected user=${socket.data.user.id} sid=${socket.id}`);
    }
    attachHandlers(ioInstance, socket);
  });

  return ioInstance;
};

export const getIO = () => {
  if (!ioInstance) throw new Error("socket.io not initialised — call initSocket(httpServer) first");
  return ioInstance;
};
