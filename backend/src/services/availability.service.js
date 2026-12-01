import redisClient from "../config/redis.js";
import prisma from "../config/prisma.js";
import storage from "../utils/storage/s3.storage.js";
import { key } from "../utils/rediskey.js";
import ApiError from "../utils/apiError.js";
import { haversineKm, hasCoords } from "../utils/geo.js";
import { isUserConnected } from "../sockets/registry.js";

// Heartbeat TTL governs how long a creator is considered "alive" without a
// fresh ping. Browsers throttle background-tab intervals (often to >=60s), so
// keep a 3-minute TTL and treat an active Socket.IO connection as alive.
const HEARTBEAT_TTL_SECONDS = 180;

// Allowed presence states (kept narrow on purpose — "offline" is implicit
// when the lastSeen key is absent, so it isn't an enum value here).
export const STATUS = Object.freeze({
  ONLINE: "online",
  IN_CALL: "in_call",
  STREAMING: "streaming",
});

const VALID_STATUSES = new Set(Object.values(STATUS));

// In-memory fallback used when Redis is disconnected (e.g. local dev without
// Redis). Mirrors the 60s heartbeat TTL so presence survives page refreshes
// instead of silently returning 0 online creators.
const memoryPresence = new Map(); // userId -> { status, lastSeenMs, expiresAt }

const pruneMemoryPresence = () => {
  const now = Date.now();
  const scanned = memoryPresence.size;
  let removed = 0;
  for (const [uid, entry] of memoryPresence.entries()) {
    if (now >= entry.expiresAt) {
      if (isUserConnected(uid)) {
        entry.lastSeenMs = now;
        entry.expiresAt = now + HEARTBEAT_TTL_SECONDS * 1000;
      } else {
        memoryPresence.delete(uid);
        removed += 1;
      }
    }
  }
  return { scanned, removed };
};

// Redis key plan:
//   availability:online        — Set of userIds known to have heartbeat-alive sessions
//   availability:lastSeen:<id> — String, expires at HEARTBEAT_TTL_SECONDS, value=ms
//   availability:status:<id>   — String enum, mirrors lastSeen TTL so it expires together
const onlineSetKey = () => key("availability:online");
const lastSeenKey = (userId) => key(`availability:lastSeen:${userId}`);
const statusKey = (userId) => key(`availability:status:${userId}`);

const PUBLIC_PROFILE_FIELDS = {
  id: true,
  userId: true,
  bio: true,
  ratePerMinute: true,
  profilePicture: true,
  country: true,
  gender: true,
  // latitude/longitude are selected for server-side distance math only — they
  // are stripped from the response so we never leak exact coordinates.
  latitude: true,
  longitude: true,
  dateOfBirth: true,
  createdAt: true,
  user: { select: { id: true, name: true, role: true } },
};

// Removes ids from the online set whose lastSeen key has TTL-expired.
// Returns the still-alive subset. Cheap because EXISTS is O(1) per key.
const pruneStaleIds = async (userIds) => {
  if (!userIds || !userIds.length) return [];
  try {
    if (!redisClient.isOpen) return userIds;

    const aliveFlags = await Promise.all(
      userIds.map((id) => redisClient.exists(lastSeenKey(id)).catch(() => true))
    );

    const alive = [];
    const stale = [];
    const stillSocketConnected = [];
    userIds.forEach((id, idx) => {
      if (aliveFlags[idx]) {
        alive.push(id);
      } else if (isUserConnected(id)) {
        alive.push(id);
        stillSocketConnected.push(id);
      } else {
        stale.push(id);
      }
    });

    if (stillSocketConnected.length) {
      const nowStr = Date.now().toString();
      await Promise.all(
        stillSocketConnected.map((id) =>
          redisClient
            .set(lastSeenKey(id), nowStr, { EX: HEARTBEAT_TTL_SECONDS })
            .catch(() => { })
        )
      );
    }

    if (stale.length) {
      await redisClient.sRem(onlineSetKey(), stale).catch(() => { });
      // Status keys typically expire on their own TTL, but if a stale entry slipped
      // through somehow we explicitly clean it up to avoid drift.
      await Promise.all(stale.map((id) => redisClient.del(statusKey(id)).catch(() => { })));
    }
    return alive;
  } catch (err) {
    console.error("[availability] pruneStaleIds warning:", err.message);
    return userIds;
  }
};

export const getAliveOnlineSet = async () => {
  try {
    if (!redisClient.isOpen) {
      pruneMemoryPresence();
      return new Set(memoryPresence.keys());
    }
    const ids = await redisClient.sMembers(onlineSetKey());
    const aliveIds = await pruneStaleIds(ids);
    return new Set(aliveIds);
  } catch (err) {
    console.error("[availability] getAliveOnlineSet warning:", err.message);
    return new Set();
  }
};

// Heartbeat: marks a creator as ONLINE (default state) and refreshes TTL.
// We keep the existing status if the creator was IN_CALL/STREAMING — the
// heartbeat shouldn't downgrade a richer state.
export const setCreatorOnline = async (userId) => {
  const profile = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: { isOnboarded: true },
  });

  if (!profile || !profile.isOnboarded) {
    throw new ApiError(409, "Creator profile not onboarded");
  }

  if (!redisClient.isOpen) {
    pruneMemoryPresence();
    const existing = memoryPresence.get(userId)?.status;
    const nextStatus = existing && VALID_STATUSES.has(existing) ? existing : STATUS.ONLINE;
    const now = Date.now();
    memoryPresence.set(userId, {
      status: nextStatus,
      lastSeenMs: now,
      expiresAt: now + HEARTBEAT_TTL_SECONDS * 1000,
    });
    return { userId, status: nextStatus, ttlSeconds: HEARTBEAT_TTL_SECONDS };
  }

  try {
    const existing = await redisClient.get(statusKey(userId)).catch(() => null);
    const nextStatus = existing && VALID_STATUSES.has(existing) ? existing : STATUS.ONLINE;

    await redisClient.set(lastSeenKey(userId), Date.now().toString(), {
      EX: HEARTBEAT_TTL_SECONDS,
    }).catch(() => { });
    await redisClient.set(statusKey(userId), nextStatus, { EX: HEARTBEAT_TTL_SECONDS }).catch(() => { });
    await redisClient.sAdd(onlineSetKey(), userId).catch(() => { });
    return { userId, status: nextStatus, ttlSeconds: HEARTBEAT_TTL_SECONDS };
  } catch (err) {
    console.error("[availability] setCreatorOnline warning:", err.message);
    return { userId, status: STATUS.ONLINE, ttlSeconds: HEARTBEAT_TTL_SECONDS };
  }
};

// Explicit offline — used by /availability/offline and on socket disconnect.
export const setCreatorOffline = async (userId) => {
  memoryPresence.delete(userId);
  if (!redisClient.isOpen) return { userId };
  try {
    await redisClient.sRem(onlineSetKey(), userId).catch(() => { });
    await redisClient.del(lastSeenKey(userId)).catch(() => { });
    await redisClient.del(statusKey(userId)).catch(() => { });
  } catch (err) {
    console.error("[availability] setCreatorOffline warning:", err.message);
  }
  return { userId };
};

// Set explicit status (e.g., when a call starts -> in_call). The TTL is
// refreshed alongside so the status doesn't outlive the lastSeen key.
export const setCreatorStatus = async (userId, status) => {
  if (!VALID_STATUSES.has(status)) {
    throw new ApiError(400, `status must be one of: ${[...VALID_STATUSES].join(", ")}`);
  }

  if (!redisClient.isOpen) {
    const now = Date.now();
    memoryPresence.set(userId, {
      status,
      lastSeenMs: now,
      expiresAt: now + HEARTBEAT_TTL_SECONDS * 1000,
    });
    return { userId, status, ttlSeconds: HEARTBEAT_TTL_SECONDS };
  }

  try {
    // Setting a status implies the creator is alive — refresh lastSeen too.
    await redisClient.set(lastSeenKey(userId), Date.now().toString(), {
      EX: HEARTBEAT_TTL_SECONDS,
    }).catch(() => { });
    await redisClient.set(statusKey(userId), status, { EX: HEARTBEAT_TTL_SECONDS }).catch(() => { });
    await redisClient.sAdd(onlineSetKey(), userId).catch(() => { });
  } catch (err) {
    console.error("[availability] setCreatorStatus warning:", err.message);
  }
  return { userId, status, ttlSeconds: HEARTBEAT_TTL_SECONDS };
};

// Returns online creators, optionally hard-filtered by `gender` and sorted
// nearest-first when the caller (a viewer) supplies their own `lat`/`lng`.
// Creators without stored coordinates sort to the end with distanceKm: null.
export const getOnlineCreatorsWithProfile = async ({ limit = 50, gender, lat, lng } = {}) => {
  try {
    let aliveIds = [];
    let statusByUserId = {};

    if (!redisClient.isOpen) {
      pruneMemoryPresence();
      aliveIds = [...memoryPresence.keys()];
      statusByUserId = Object.fromEntries(
        aliveIds.map((id) => [id, memoryPresence.get(id)?.status || STATUS.ONLINE])
      );
    } else {
      const ids = await redisClient.sMembers(onlineSetKey());
      aliveIds = await pruneStaleIds(ids);
    }

    if (!aliveIds.length) return { total: 0, creators: [] };

    // Gender is applied at the DB layer so the count and ordering below reflect
    // only the creators the viewer actually wants to see. We deliberately also
    // include creators with no gender set (legacy profiles onboarded before the
    // gender field existed) so they never silently disappear from the list.
    const where = { userId: { in: aliveIds }, isOnboarded: true };
    if (gender) where.OR = [{ gender }, { gender: null }];

    const creators = await prisma.creatorProfile.findMany({
      where,
      select: PUBLIC_PROFILE_FIELDS,
    });

    if (redisClient.isOpen) {
      // Decorate with current status so the UI can show "Live" badges etc.
      const statuses = await Promise.all(
        creators.map((c) => redisClient.get(statusKey(c.userId)).catch(() => null))
      );
      statusByUserId = Object.fromEntries(
        creators.map((c, idx) => [c.userId, statuses[idx] || STATUS.ONLINE])
      );
    }

    const viewerHasCoords = hasCoords(lat, lng);

    let decorated = await Promise.all(
      creators.map(async (c) => {
        // Strip exact coordinates from the response; only the derived distance
        // (rounded) is exposed to clients.
        const { latitude, longitude, ...rest } = c;
        const distanceKm =
          viewerHasCoords && hasCoords(latitude, longitude)
            ? Math.round(haversineKm(lat, lng, latitude, longitude) * 10) / 10
            : null;
        return {
          ...rest,
          profilePicture: await storage.resolvePictureRef(rest.profilePicture),
          status: statusByUserId[c.userId] || STATUS.ONLINE,
          distanceKm,
        };
      })
    );

    if (viewerHasCoords) {
      // Nearest first; creators without coordinates (null) go last.
      decorated.sort((a, b) => {
        const da = a.distanceKm ?? Infinity;
        const db = b.distanceKm ?? Infinity;
        return da - db;
      });
    }

    return {
      total: decorated.length,
      creators: decorated.slice(0, limit),
    };
  } catch (err) {
    console.error("[availability] getOnlineCreatorsWithProfile warning:", err.message);
    return { total: 0, creators: [] };
  }
};

export const getOnlineCount = async () => {
  try {
    if (!redisClient.isOpen) {
      pruneMemoryPresence();
      return memoryPresence.size;
    }
    const ids = await redisClient.sMembers(onlineSetKey());
    const aliveIds = await pruneStaleIds(ids);
    return aliveIds.length;
  } catch (err) {
    console.error("[availability] getOnlineCount warning:", err.message);
    return 0;
  }
};

// Returns the full status object for one creator. `isOnline=false` when the
// lastSeen key has expired — caller should treat status=null as "offline".
export const isCreatorOnline = async (userId) => {
  try {
    if (!redisClient.isOpen) {
      pruneMemoryPresence();
      const entry = memoryPresence.get(userId);
      if (!entry) {
        return { userId, isOnline: false, status: "offline", lastSeen: null };
      }
      return {
        userId,
        isOnline: true,
        status: VALID_STATUSES.has(entry.status) ? entry.status : STATUS.ONLINE,
        lastSeen: new Date(entry.lastSeenMs).toISOString(),
      };
    }
    const [lastSeenRaw, statusRaw] = await Promise.all([
      redisClient.get(lastSeenKey(userId)).catch(() => null),
      redisClient.get(statusKey(userId)).catch(() => null),
    ]);

    if (!lastSeenRaw) {
      await redisClient.sRem(onlineSetKey(), userId).catch(() => { });
      await redisClient.del(statusKey(userId)).catch(() => { });
      return { userId, isOnline: false, status: "offline", lastSeen: null };
    }

    const lastSeenMs = Number(lastSeenRaw);
    return {
      userId,
      isOnline: true,
      status: statusRaw && VALID_STATUSES.has(statusRaw) ? statusRaw : STATUS.ONLINE,
      lastSeen: Number.isFinite(lastSeenMs) ? new Date(lastSeenMs).toISOString() : null,
    };
  } catch (err) {
    console.error("[availability] isCreatorOnline warning:", err.message);
    return { userId, isOnline: false, status: "offline", lastSeen: null };
  }
};

export const cleanupStaleCreators = async () => {
  try {
    if (!redisClient.isOpen) return pruneMemoryPresence();
    const ids = await redisClient.sMembers(onlineSetKey());
    const aliveIds = await pruneStaleIds(ids);
    return { scanned: ids.length, removed: ids.length - aliveIds.length };
  } catch (err) {
    console.error("[availability] cleanupStaleCreators warning:", err.message);
    return { scanned: 0, removed: 0 };
  }
};
