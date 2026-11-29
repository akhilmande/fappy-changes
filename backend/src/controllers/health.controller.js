import prisma from "../config/prisma.js";
import asyncHandler from "../utils/asyncHandler.js";
import { checkAgoraHealth } from "../utils/agora.health.js";

const checkDbHealth = async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      service: "database",
      status: "healthy",
      state: "connected",
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    return {
      service: "database",
      status: "unhealthy",
      state: "disconnected",
      error: err.message,
      timestamp: new Date().toISOString(),
    };
  }
};

export const healthCheck = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

export const detailedHealthCheck = asyncHandler(async (req, res) => {
  const services = [await checkDbHealth(), checkAgoraHealth()];
  const isHealthy = services.every((s) => s.status === "healthy");

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    status: isHealthy ? "healthy" : "degraded",
    uptime: process.uptime(),
    services,
    timestamp: new Date().toISOString(),
  });
});
