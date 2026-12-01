import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import * as userService from "../services/user.service.js";
import { attachHandlers } from "./handlers.js";

let ioInstance = null;

// Initialise socket.io and attach it to the existing HTTP server. Call once
// from server.js after the http server is created but before .listen().
export const initSocket = (httpServer) => {
  if (ioInstance) return ioInstance;

  ioInstance = new Server(httpServer, {
    // Match Express CORS (app.js): allow any origin dynamically and permit
    // ngrok-skip-browser-warning. Without this, browsers (which omit Origin on
    // same-origin GETs but send it on POSTs and WebSocket upgrades) fail the
    // polling POST handshake with "xhr post error" whenever the live domain,
    // localhost port, or 127.0.0.1 isn't listed verbatim in CLIENT_URL.
    cors: {
      origin: true,
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization", "ngrok-skip-browser-warning"],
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
