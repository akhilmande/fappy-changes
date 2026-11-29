import { createClient } from "redis";


const redisOptions = {};

if (process.env.REDIS_URL) {
  redisOptions.url = process.env.REDIS_URL;
}

if (process.env.REDIS_PASSWORD) {
  redisOptions.password = process.env.REDIS_PASSWORD;
}

const redisClient = createClient(redisOptions);


redisClient.on("error", (err) => {
  console.error(" Redis Error:", err.message);
});


redisClient.on("connect", () => {
  console.log(" Redis connected");
});

redisClient.on("ready", () => {
  console.log(" Redis ready to use");
});


redisClient.on("end", () => {
  console.log(" Redis connection closed");
});

redisClient.on("reconnecting", () => {
  console.log(" Redis reconnecting...");
});

export const connectRedis = async () => {
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  } catch (error) {
    console.error(" Failed to connect Redis:", error.message);
  }
};


export default redisClient;