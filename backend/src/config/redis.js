import { createClient } from "redis";


const redisOptions = {};

if (process.env.REDIS_URL) {
  redisOptions.url = process.env.REDIS_URL;
}

if (process.env.REDIS_PASSWORD) {
  redisOptions.password = process.env.REDIS_PASSWORD;
}

const redisClient = createClient(redisOptions);
let redisUsable = false;

export const isRedisUsable = () => redisUsable && redisClient.isOpen;


redisClient.on("error", (err) => {
  if (/NOAUTH|WRONGPASS/i.test(err?.message || "")) {
    redisUsable = false;
  }
  console.error(" Redis Error:", err.message);
});


redisClient.on("connect", () => {
  console.log(" Redis connected");
});


redisClient.on("ready", () => {
  console.log(" Redis ready to use");
});


redisClient.on("end", () => {
  redisUsable = false;
  console.log(" Redis connection closed");
});


redisClient.on("reconnecting", () => {
  redisUsable = false;
  console.log(" Redis reconnecting...");
});

export const connectRedis = async () => {
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    // Verify auth/commands work (a password-protected Redis opens TCP first
    // and rejects commands with NOAUTH, which would otherwise break presence).
    await redisClient.ping();
    redisUsable = true;
  } catch (error) {
    redisUsable = false;
    console.error(
      " Failed to connect/authenticate Redis (falling back to in-memory presence):",
      error.message
    );
    if (redisClient.isOpen) {
      await redisClient.disconnect().catch(() => {});
    }
  }
};


export default redisClient;
