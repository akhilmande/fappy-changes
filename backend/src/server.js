// Must be first: loads .env (relative to the source file) before any module
// that reads process.env at import time, e.g. config/s3.js.
import "./config/loadEnv.js";

import http from "http";
import app from "./app.js";
import prisma from "./config/prisma.js";
import redisClient, { connectRedis } from "./config/redis.js";
import { initSocket } from "./sockets/index.js";
import { cleanupStalePrivateCallsOnBoot } from "./services/calls.service.js";

const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Attach socket.io to the SAME http server that Express is mounted on so
// REST and websocket share the port and lifecycle. Must happen before listen.
initSocket(server);


const startServer = async () => {
  try {
    await prisma.$connect();
    console.log("Prisma connected");

    await connectRedis();

    await cleanupStalePrivateCallsOnBoot().catch((err) => {
      console.error("Stale call cleanup warning:", err.message);
    });

    server.listen(PORT, () => {
      console.log(` Server running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Error during startup:", error);
    process.exit(1);
  }
};

startServer();

const shutdown = async (signal) => {
  console.log(` ${signal} received. Shutting down gracefully...`);

  server.close(async () => {
    try {
      await prisma.$disconnect();
      if (redisClient.isOpen) await redisClient.quit().catch(() => { });

      console.log(" All connections closed. Process terminated");
      process.exit(0);
    } catch (err) {
      console.error("Error during shutdown:", err);
      process.exit(1);
    }
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", async (err) => {
  console.error(" Unhandled Rejection:", err);

  await prisma.$disconnect();
  if (redisClient.isOpen) await redisClient.quit().catch(() => { });
  process.exit(1);
});

process.on("uncaughtException", async (err) => {
  console.error(" Uncaught Exception:", err);

  await prisma.$disconnect();
  if (redisClient.isOpen) await redisClient.quit().catch(() => { });
  process.exit(1);
});
