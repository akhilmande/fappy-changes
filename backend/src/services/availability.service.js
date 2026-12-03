import redisClient, { isRedisUsable } from "../config/redis.js";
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
    if (!isRedisUsable()) return userIds;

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
        stillSocketConnected.flatMap((id) => [
          redisClient
            .set(lastSeenKey(id), nowStr, { EX: HEARTBEAT_TTL_SECONDS })
            .catch(() => { }),
          redisClient.expire(statusKey(id), HEARTBEAT_TTL_SECONDS).catch(() => { }),
        ])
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

const getActiveLiveHostIds = async (knownAliveSet) => {
  try {
    const liveCalls = await prisma.call.findMany({
      where: { callType: "LIVESTREAM", status: "LIVE" },
      select: { callerId: true },
    });
    // Only surface hosts who are in the presence store or currently hold an
    // active socket connection so orphaned DB rows from a crash can't leak.
    return liveCalls
      .map((c) => c.callerId)
      .filter((id) => knownAliveSet.has(id) || isUserConnected(id));
  } catch {
    return [];
  }
};

// Returns Set of userIds currently in a live ACCEPTED 1:1 call where both
// participants still hold active sockets (prevents stale "in_call" from locking
// a creator after a crash, disconnect, or missed hangup).
const getActiveInCallIds = async () => {
  try {
    const activeCalls = await prisma.call.findMany({
      where: {
        callType: { in: ["PRIVATE_CALL", "AUDIO_CALL"] },
        status: "ACCEPTED",
      },
      select: { callerId: true, calleeId: true },
    });
    const ids = new Set();
    activeCalls.forEach((c) => {
      if (isUserConnected(c.callerId) && (!c.calleeId || isUserConnected(c.calleeId))) {
        if (c.callerId) ids.add(c.callerId);
        if (c.calleeId) ids.add(c.calleeId);
      }
    });
    return ids;
  } catch {
    return new Set();
  }
};

// Downgrade stale in_call / streaming back to online when no matching active
// call or livestream exists in Postgres.
const reconcileRichStatus = async (userId, rawStatus) => {
  if (rawStatus === STATUS.IN_CALL) {
    const active = await prisma.call.findFirst({
      where: {
        callType: { in: ["PRIVATE_CALL", "AUDIO_CALL"] },
        status: "ACCEPTED",
        OR: [{ callerId: userId }, { calleeId: userId }],
      },
      select: { callerId: true, calleeId: true },
    }).catch(() => null);
    if (!active || !isUserConnected(active.callerId) || (active.calleeId && !isUserConnected(active.calleeId))) {
      return STATUS.ONLINE;
    }
    return STATUS.IN_CALL;
  }
  if (rawStatus === STATUS.STREAMING) {
    const live = await prisma.call.findFirst({
      where: { callerId: userId, callType: "LIVESTREAM", status: "LIVE" },
      select: { id: true },
    }).catch(() => null);
    return live ? STATUS.STREAMING : STATUS.ONLINE;
  }
  return VALID_STATUSES.has(rawStatus) ? rawStatus : STATUS.ONLINE;
};

// Returns Map<userId, status> for all currently online/in_call/streaming
// creators, combining presence storage with active LIVE streams in Postgres.
export const getOnlineStatusMap = async () => {
  try {
    const statusMap = new Map();

    if (!isRedisUsable()) {
      pruneMemoryPresence();
      for (const [uid, entry] of memoryPresence.entries()) {
        statusMap.set(uid, VALID_STATUSES.has(entry.status) ? entry.status : STATUS.ONLINE);
      }
    } else {
      const ids = await redisClient.sMembers(onlineSetKey());
      const aliveIds = await pruneStaleIds(ids);
      if (aliveIds.length) {
        const statuses = await Promise.all(
          aliveIds.map((id) => redisClient.get(statusKey(id)).catch(() => null))
        );
        aliveIds.forEach((id, idx) => {
          const st = statuses[idx];
          statusMap.set(id, st && VALID_STATUSES.has(st) ? st : STATUS.ONLINE);
        });
      }
    }

    const [liveHosts, activeInCallIds] = await Promise.all([
      getActiveLiveHostIds(new Set(statusMap.keys())),
      getActiveInCallIds(),
    ]);
    const liveHostSet = new Set(liveHosts);

    // Self-heal stale in_call / streaming states when no active session exists.
    const staleHeals = [];
    for (const [uid, st] of statusMap.entries()) {
      if (st === STATUS.IN_CALL && !activeInCallIds.has(uid)) {
        statusMap.set(uid, STATUS.ONLINE);
        staleHeals.push(uid);
      } else if (st === STATUS.STREAMING && !liveHostSet.has(uid)) {
        statusMap.set(uid, STATUS.ONLINE);
        staleHeals.push(uid);
      }
    }
    if (staleHeals.length) {
      staleHeals.forEach((uid) => {
        if (!isRedisUsable()) {
          const entry = memoryPresence.get(uid);
          if (entry) entry.status = STATUS.ONLINE;
        } else {
          redisClient.set(statusKey(uid), STATUS.ONLINE, { EX: HEARTBEAT_TTL_SECONDS }).catch(() => {});
        }
      });
    }

    liveHosts.forEach((id) => statusMap.set(id, STATUS.STREAMING));

    return statusMap;
  } catch (err) {
    console.error("[availability] getOnlineStatusMap warning:", err.message);
    return new Map();
  }
};

export const getAliveOnlineSet = async () => {
  const statusMap = await getOnlineStatusMap();
  return new Set(statusMap.keys());
};

// Heartbeat: marks a creator as ONLINE (default state) and refreshes TTL.
// Keeps IN_CALL/STREAMING only while a matching active session still exists.
export const setCreatorOnline = async (userId) => {
  const profile = await prisma.creatorProfile.findUnique({
    where: { userId },
    select: { isOnboarded: true },
  });

  if (!profile || !profile.isOnboarded) {
    throw new ApiError(409, "Creator profile not onboarded");
  }

  if (!isRedisUsable()) {
    pruneMemoryPresence();
    const existing = memoryPresence.get(userId)?.status;
    const nextStatus = await reconcileRichStatus(userId, existing);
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
    const nextStatus = await reconcileRichStatus(userId, existing);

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
  if (!isRedisUsable()) return { userId };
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

  if (!isRedisUsable()) {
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
    const statusMap = await getOnlineStatusMap();
    const aliveIds = [...statusMap.keys()];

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
          status: statusMap.get(c.userId) || STATUS.ONLINE,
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
  const statusMap = await getOnlineStatusMap();
  return statusMap.size;
};

// Returns the full status object for one creator. `isOnline=false` when the
// lastSeen key has expired — caller should treat status=null as "offline".
export const isCreatorOnline = async (userId) => {
  try {
    const statusMap = await getOnlineStatusMap();
    const status = statusMap.get(userId);
    if (!status) {
      return { userId, isOnline: false, status: "offline", lastSeen: null };
    }

    let lastSeen = null;
    if (!isRedisUsable()) {
      const entry = memoryPresence.get(userId);
      lastSeen = entry ? new Date(entry.lastSeenMs).toISOString() : new Date().toISOString();
    } else {
      const lastSeenRaw = await redisClient.get(lastSeenKey(userId)).catch(() => null);
      const lastSeenMs = Number(lastSeenRaw);
      lastSeen = Number.isFinite(lastSeenMs) && lastSeenMs > 0
        ? new Date(lastSeenMs).toISOString()
        : new Date().toISOString();
    }

    return { userId, isOnline: true, status, lastSeen };
  } catch (err) {
    console.error("[availability] isCreatorOnline warning:", err.message);
    return { userId, isOnline: false, status: "offline", lastSeen: null };
  }
};

export const cleanupStaleCreators = async () => {
  try {
    if (!isRedisUsable()) return pruneMemoryPresence();
    const ids = await redisClient.sMembers(onlineSetKey());
    const aliveIds = await pruneStaleIds(ids);
    return { scanned: ids.length, removed: ids.length - aliveIds.length };
  } catch (err) {
    console.error("[availability] cleanupStaleCreators warning:", err.message);
    return { scanned: 0, removed: 0 };
  }
};
