import { cleanupStaleCreators } from "../services/availability.service.js";

const DEFAULT_INTERVAL_MS = 60_000;

let timer = null;

export const startAvailabilityCleanupJob = (intervalMs = DEFAULT_INTERVAL_MS) => {
  if (timer) return timer;

  timer = setInterval(async () => {
    try {
      const { scanned, removed } = await cleanupStaleCreators();
      if (removed > 0) {
        console.log(
          `[availability-cleanup] scanned=${scanned} removed=${removed}`
        );
      }
    } catch (err) {
      console.error("[availability-cleanup] failed:", err.message);
    }
  }, intervalMs);

  if (typeof timer.unref === "function") timer.unref();
  return timer;
};

export const stopAvailabilityCleanupJob = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
};
