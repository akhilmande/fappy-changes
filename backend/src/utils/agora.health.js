import {
  generateRtcToken,
  generateRtmToken,
} from "../services/agora.services.js";

export const checkAgoraHealth = () => {
  try {
    generateRtcToken({ channelName: "health-check", uid: 0 });
    generateRtmToken({ uid: "health-check-user" });

    return {
      service: "agora",
      status: "healthy",
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    return {
      service: "agora",
      status: "unhealthy",
      error: err.message,
      timestamp: new Date().toISOString(),
    };
  }
};
