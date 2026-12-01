import redisClient, { isRedisUsable } from "../config/redis.js";
import { key } from "../utils/rediskey.js";

// Simple fixed-window rate limit backed by Redis INCR + EX. Cheap and safe
// across multiple backend processes; for true smoothing we'd swap to a
// sliding window, but the call:invite spam threshold doesn't need it.

const callInviteKey = (userId) => key(`ratelimit:call:invite:${userId}`);
const chatSendKey = (userId) => key(`ratelimit:chat:send:${userId}`);

const consume = async (redisKey, max, windowSeconds) => {
  try {
    if (!isRedisUsable()) return true;
    const count = await redisClient.incr(redisKey);
    if (count === 1) {
      await redisClient.expire(redisKey, windowSeconds);
    }
    return count <= max;
  } catch (err) {
    // If Redis encounters error or auth failure, fail open to avoid blocking valid user actions
    return true;
  }
};

// Call invites: 5 per 60s per user. Prevents one client from looping
// initiate -> invite on a creator.
export const allowCallInvite = (userId) =>
  consume(callInviteKey(userId), 5, 60);

// Chat send: 30 messages per 10s. Generous for normal conversation but
// catches a malicious script flooding the channel.
export const allowChatSend = (userId) =>
  consume(chatSendKey(userId), 30, 10);

const streamChatKey = (userId) => key(`ratelimit:stream:chat:${userId}`);

// Live-stream chat: 10 messages per 10s. Tighter than 1:1 chat because a
// stream message fans out to every viewer in the room, so the amplification
// makes flooding more costly.
export const allowStreamChat = (userId) =>
  consume(streamChatKey(userId), 10, 10);

const streamGiftKey = (userId) => key(`ratelimit:stream:gift:${userId}`);

// Live-stream gifts: 5 per 10s. Gifts move money, so keep this modest to blunt
// accidental double-taps and abuse; the atomic balance check is the real guard.
export const allowStreamGift = (userId) =>
  consume(streamGiftKey(userId), 5, 10);

const dmSendKey = (userId) => key(`ratelimit:dm:send:${userId}`);
const dmTypingKey = (userId) => key(`ratelimit:dm:typing:${userId}`);

// DM send: 20 messages per 10s.
export const allowDmSend = (userId) => consume(dmSendKey(userId), 20, 10);

// DM typing: 10 events per 5s — prevents flooding the typing indicator.
export const allowDmTyping = (userId) => consume(dmTypingKey(userId), 10, 5);
