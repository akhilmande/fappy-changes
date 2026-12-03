import { v4 as uuid } from "uuid";
import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";
import { generateRtcToken } from "./agora.services.js";
import * as walletService from "./wallet.service.js";
import * as settingsService from "./settings.service.js";
import { isSubscribed } from "./subscription.service.js";
import * as availabilityService from "./availability.service.js";
import { isUserConnected } from "../sockets/registry.js";
import redisClient from "../config/redis.js";

// HTTP 402 Payment Required. Thrown when the paying viewer can't cover even one
// minute of a 1:1 call. The frontend keys off this status / code to show the
// "insufficient balance — top up" prompt and block the join.
const insufficientBalanceError = (required, balance) =>
  new ApiError(402, "Insufficient balance — top up your wallet to start this call", [
    { code: "INSUFFICIENT_BALANCE", required, balance },
  ]);

// HTTP 402 as well, with a distinct code so the frontend can route the user to
// the subscription page instead of the wallet top-up prompt.
const subscriptionRequiredError = (message) =>
  new ApiError(402, message, [{ code: "SUBSCRIPTION_REQUIRED" }]);

// Free-preview bookkeeping. One preview per (stream, viewer), remembered in
// Redis just long enough to outlive the preview itself — a viewer who comes
// back to the same stream much later is not the abuse case we're guarding
// against, and letting the key lapse keeps this self-cleaning.
const previewKey = (callId, userId) => `creatorapp:stream:preview:${callId}:${userId}`;

const previewAlreadyUsed = async (callId, userId) => {
  try {
    return (await redisClient.get(previewKey(callId, userId))) !== null;
  } catch {
    // Redis down: fail OPEN. A viewer getting an extra preview is a far better
    // failure than the paywall bricking every livestream on the platform.
    return false;
  }
};

const markPreviewUsed = async (callId, userId, previewSeconds) => {
  try {
    // Keep the marker a good while past the preview so a quick refresh can't
    // slip through the gap between expiry and re-request.
    await redisClient.set(previewKey(callId, userId), "1", {
      EX: Math.max(60, previewSeconds * 4),
    });
  } catch {
    /* see previewAlreadyUsed — non-fatal */
  }
};

// Statuses where the call is no longer active. Used to short-circuit token
// requests for completed calls and to compute durationSec on transition.
const TERMINAL_STATUSES = new Set(["REJECTED", "MISSED", "ENDED", "CANCELLED"]);

// Promotional free talk time for this viewer↔creator pairing.
//
// The allowance is ONCE PER CREATOR, EVER: it applies only if the viewer has
// never had a call with this creator that actually connected. Deriving it from
// call history rather than a separate ledger means there's no state to keep in
// sync, and it closes the obvious abuse — hanging up at 59s and redialling
// forever — because the first connected call burns the allowance for good.
//
// Consequence worth knowing: a viewer who connects and drops after 5s has spent
// their whole free minute with that creator. That's the deliberate trade for
// not tracking partial consumption.
export const freeSecondsFor = async ({ viewerId, creatorId }) => {
  if (!viewerId || !creatorId) return 0;

  const freeSeconds = await settingsService.getSetting("callFreeSeconds");
  if (freeSeconds <= 0) return 0;

  const priorConnected = await prisma.call.findFirst({
    where: {
      callerId: viewerId,
      calleeId: creatorId,
      callType: { in: ["PRIVATE_CALL", "AUDIO_CALL"] },
      connectedAt: { not: null },
    },
    select: { id: true },
  });

  return priorConnected ? 0 : freeSeconds;
};

const CALL_PUBLIC_FIELDS = {
  id: true,
  channelName: true,
  callerId: true,
  calleeId: true,
  callType: true,
  status: true,
  rateSnapshotPerMinute: true,
  startedAt: true,
  connectedAt: true,
  endedAt: true,
  durationSec: true,
  createdAt: true,
  updatedAt: true,
};

// Agora's RTC tokens key off a numeric uid. Our user ids are UUIDs, so we
// hash them to a stable 32-bit unsigned int. Collisions in a 1:1 channel
// are vanishingly rare and would just mean two devices joining as the same
// "logical" user, which is fine for MVP. (Switch to per-session uids if/when
// we add multi-device support.)
export const userIdToAgoraUid = (userId) => {
  let hash = 2166136261;
  for (let i = 0; i < userId.length; i++) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Force into 31-bit positive range to dodge any signed-int issues clientside.
  return hash >>> 1;
};

// 1:1 call: viewer (caller) -> creator (callee). callType is PRIVATE_CALL
// (video) or AUDIO_CALL — both share the same lifecycle and channel naming,
// only the rate snapshot and channel prefix differ. We refuse to create a
// second outbound call for the same caller while one is still active so the
// caller can't ring two creators simultaneously.
export const initiatePrivateCall = async ({ callerId, calleeUserId, callType = "PRIVATE_CALL" }) => {
  if (callerId === calleeUserId) {
    throw new ApiError(400, "You cannot call yourself");
  }
  if (callType !== "PRIVATE_CALL" && callType !== "AUDIO_CALL") {
    throw new ApiError(400, "Invalid callType for 1:1 call");
  }

  const [caller, callee, presence] = await Promise.all([
    prisma.user.findUnique({
      where: { id: callerId },
      select: { id: true, role: true, status: true },
    }),
    prisma.user.findUnique({
      where: { id: calleeUserId },
      select: {
        id: true,
        role: true,
        status: true,
        creatorProfile: {
          select: { isOnboarded: true, approvalStatus: true, ratePerMinute: true, audioRatePerMinute: true },
        },
      },
    }),
    availabilityService.isCreatorOnline(calleeUserId),
  ]);

  if (!caller || caller.status !== "ACTIVE") {
    throw new ApiError(403, "Your account is not active");
  }

  if (!callee) throw new ApiError(404, "Callee not found");
  if (callee.status !== "ACTIVE" || callee.creatorProfile?.approvalStatus === "REJECTED") {
    throw new ApiError(400, "Creator account is not available");
  }
  if (callee.role !== "CREATOR" || !callee.creatorProfile?.isOnboarded) {
    throw new ApiError(400, "Callee is not an onboarded creator");
  }

  if (presence?.status === "streaming") {
    throw new ApiError(409, "Creator is currently live streaming and unavailable for 1:1 calls");
  }
  if (presence?.status === "in_call") {
    throw new ApiError(409, "Creator is currently in another call");
  }

  // Block concurrent outbound calls per caller. The existing socket disconnect
  // cleanup ends stale active calls, but a refresh-while-ringing leaves rows
  // in INITIATED/RINGING — guard explicitly so we never create two parallel
  // call rows for the same user.
  const callerActive = await prisma.call.findFirst({
    where: {
      callerId,
      status: { in: ["INITIATED", "RINGING", "ACCEPTED"] },
      callType: { in: ["PRIVATE_CALL", "AUDIO_CALL"] },
    },
    select: { id: true },
  });
  if (callerActive) {
    throw new ApiError(409, "You already have an active call — end it before starting a new one");
  }

  // Audio calls bill at the creator's audioRatePerMinute; video calls at
  // ratePerMinute. Both are creator-configured (see the profile edit form). The
  // chosen rate is snapshotted onto the call so billing/history use the rate the
  // viewer agreed to at call time.
  const rate =
    callType === "AUDIO_CALL"
      ? callee.creatorProfile.audioRatePerMinute
      : callee.creatorProfile.ratePerMinute;

  // Wallet gate (fast pre-check). The viewer (caller) funds the call, so they
  // must hold at least one minute's worth before we even ring the creator.
  // This is a UX shortcut — the authoritative gate is in issueCallToken, which
  // can't be bypassed by a client skipping this endpoint.
  //
  // Skipped while promotional free time is still owed for this pairing,
  // otherwise the "first minute free" offer would be unreachable for exactly
  // the people it exists to convert: those with an empty wallet. Must mirror
  // the equivalent exemption in issueCallToken.
  const freeSeconds = await freeSecondsFor({ viewerId: callerId, creatorId: calleeUserId });
  const costPerMinute = walletService.pointsPerMinute(rate);
  if (costPerMinute > 0 && freeSeconds <= 0) {
    const balance = await walletService.getBalance(callerId);
    if (balance < costPerMinute) throw insufficientBalanceError(costPerMinute, balance);
  }

  // Prefix makes channels easy to spot in Agora console logs:
  //   pc_ private (video) call, ac_ audio call, ls_ livestream.
  const prefix = callType === "AUDIO_CALL" ? "ac_" : "pc_";
  const channelName = `${prefix}${uuid()}`;

  return prisma.call.create({
    data: {
      channelName,
      callerId,
      calleeId: calleeUserId,
      callType,
      status: "INITIATED",
      rateSnapshotPerMinute: rate,
    },
    select: CALL_PUBLIC_FIELDS,
  });
};

// LIVESTREAM: creator (caller=host) starts broadcasting; calleeId stays NULL
// because viewers join freely without a 1:1 invite. We refuse to start a new
// stream if the creator already has one in flight.
export const initiateLivestream = async ({ callerId }) => {
  const caller = await prisma.user.findUnique({
    where: { id: callerId },
    select: { role: true, creatorProfile: { select: { isOnboarded: true } } },
  });

  if (!caller || caller.role !== "CREATOR" || !caller.creatorProfile?.isOnboarded) {
    throw new ApiError(403, "Only onboarded creators can start livestreams");
  }

  const existing = await prisma.call.findFirst({
    where: { callerId, callType: "LIVESTREAM", status: { in: ["INITIATED", "LIVE"] } },
    select: { id: true, channelName: true, status: true },
  });

  // Idempotency: if the creator already has a live channel, reuse it instead
  // of orphaning channels. The frontend may call this on reconnect.
  if (existing) {
    return prisma.call.findUnique({ where: { id: existing.id }, select: CALL_PUBLIC_FIELDS });
  }

  const channelName = `ls_${uuid()}`;
  return prisma.call.create({
    data: {
      channelName,
      callerId,
      calleeId: null,
      callType: "LIVESTREAM",
      status: "LIVE",
    },
    select: CALL_PUBLIC_FIELDS,
  });
};

// Issue an Agora RTC token IF the requester is allowed in this channel.
// Allowed = caller, callee (private), OR any authenticated user (livestream
// audience). Audience members get a SUBSCRIBER token; everyone else gets
// PUBLISHER. This is the single chokepoint that enforces channel access —
// /agora/tokens/rtc remains for legacy/admin paths but should be migrated.
export const issueCallToken = async ({ callId, requesterId, requestedRole }) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    select: {
      id: true,
      channelName: true,
      callerId: true,
      calleeId: true,
      callType: true,
      status: true,
      rateSnapshotPerMinute: true,
    },
  });

  if (!call) throw new ApiError(404, "Call not found");

  if (TERMINAL_STATUSES.has(call.status)) {
    throw new ApiError(409, `Call is ${call.status.toLowerCase()} — cannot issue token`);
  }

  const isCaller = call.callerId === requesterId;
  const isCallee = call.calleeId === requesterId;
  const isLivestream = call.callType === "LIVESTREAM";

  // Authoritative wallet gate. No Agora token = no media, so this is the one
  // check that actually enforces the rule. Only the paying viewer (caller on a
  // 1:1 call) is gated; the creator joins free.
  //
  // A viewer with promotional free time still owed on this creator is let in
  // with an empty wallet — that IS the offer. They're cut off by the billing
  // settler the moment the free window closes and they can't cover the next
  // tick, so the platform is never exposed beyond the free period.
  let freeSeconds = 0;
  if (!isLivestream && isCaller) {
    freeSeconds = await freeSecondsFor({ viewerId: requesterId, creatorId: call.calleeId });
    const costPerMinute = walletService.pointsPerMinute(call.rateSnapshotPerMinute);
    if (costPerMinute > 0 && freeSeconds <= 0) {
      const balance = await walletService.getBalance(requesterId);
      if (balance < costPerMinute) throw insufficientBalanceError(costPerMinute, balance);
    }
  }

  // Authorization decision tree:
  //   PRIVATE_CALL: only caller and callee may join, both as publishers.
  //   LIVESTREAM:   the host (caller) joins as publisher; everyone else is
  //                 audience (subscriber). No allow-list because livestreams
  //                 are public — but we still require an authenticated user.
  let role;
  if (isLivestream) {
    role = isCaller ? "publisher" : "subscriber";
  } else {
    if (!isCaller && !isCallee) {
      throw new ApiError(403, "You are not a participant of this call");
    }
    role = "publisher";
  }

  // requestedRole can downgrade publisher->subscriber (e.g., a host watching
  // their own stream from another tab) but never upgrade.
  if (requestedRole === "subscriber") role = "subscriber";

  // Livestream paywall. A non-subscribing audience member gets ONE short-lived
  // token — the free preview. Enforcement is the token's own expiry, so the
  // stream dies at the deadline whatever the client does. Asking again is
  // refused (see previewAlreadyUsed) rather than silently renewed, which is
  // what stops a page refresh buying another preview.
  let preview = null;
  // TEMP: Payment gateway / livestream paywall commented out for now so fans
  // can watch livestreams without hitting the 30s preview cutoff or 402 error.
  // if (isLivestream && !isCaller) {
  //   const subscribed = await isSubscribed(requesterId, call.callerId);
  //   if (!subscribed) {
  //     const previewSeconds = await settingsService.getSetting("streamPreviewSeconds");
  //
  //     if (previewSeconds <= 0) {
  //       throw subscriptionRequiredError("A subscription is required to watch live streams");
  //     }
  //     if (await previewAlreadyUsed(call.id, requesterId)) {
  //       throw subscriptionRequiredError("Subscribe to continue watching this stream");
  //     }
  //     await markPreviewUsed(call.id, requesterId, previewSeconds);
  //     preview = { previewSeconds };
  //   }
  // }

  const uid = userIdToAgoraUid(requesterId);
  const { token, expiresAt } = generateRtcToken({
    channelName: call.channelName,
    uid,
    role,
    expireSeconds: preview?.previewSeconds,
  });

  return {
    token,
    uid,
    channelName: call.channelName,
    role,
    callType: call.callType,
    expiresAt,
    // Present only on a free-preview join, so the player knows to run a
    // countdown and show the subscribe prompt when it lapses.
    isPreview: !!preview,
    previewSeconds: preview?.previewSeconds ?? null,
    // Free promotional talk time on this 1:1 call (0 when none is owed).
    freeSeconds,
  };
};

// PATCH /calls/:id/status — only participants can mutate call state. Recompute
// timestamps to keep the durability guarantee accurate (we charge per minute,
// so durationSec being correct matters for billing later).
export const updateCallStatus = async ({ callId, requesterId, status }) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    select: {
      id: true,
      callerId: true,
      calleeId: true,
      callType: true,
      status: true,
      connectedAt: true,
      startedAt: true,
    },
  });

  if (!call) throw new ApiError(404, "Call not found");

  // Only participants can change status. For livestreams, only the host can
  // mark it LIVE/ENDED — viewers don't get to declare the stream over.
  const isParticipant =
    call.callerId === requesterId ||
    (call.calleeId && call.calleeId === requesterId);
  if (!isParticipant) {
    throw new ApiError(403, "You are not a participant of this call");
  }

  if (TERMINAL_STATUSES.has(call.status)) {
    throw new ApiError(409, `Call is already ${call.status.toLowerCase()}`);
  }

  const data = { status };

  // NOTE: connectedAt is deliberately NOT set on ACCEPTED. Billing must run
  // from the moment MEDIA actually connects (see markCallConnected), not from
  // the accept tap — otherwise a call stuck on "Connecting…" gets charged for
  // time where no real conversation happened.

  if (TERMINAL_STATUSES.has(status)) {
    const endedAt = new Date();
    data.endedAt = endedAt;
    // Duration is connect->end if the media ever connected; otherwise 0.
    // Accept->end without a media connect is a failed/waiting call → 0s, no charge.
    const startMs = call.connectedAt ? new Date(call.connectedAt).getTime() : null;
    data.durationSec = startMs ? Math.max(0, Math.floor((endedAt.getTime() - startMs) / 1000)) : 0;
  }

  const updated = await prisma.call.update({
    where: { id: callId },
    data,
    select: CALL_PUBLIC_FIELDS,
  });

  if (updated.callType !== "LIVESTREAM" && TERMINAL_STATUSES.has(status)) {
    [updated.callerId, updated.calleeId].forEach((uid) => {
      if (!uid) return;
      if (isUserConnected(uid)) {
        availabilityService.setCreatorStatus(uid, "online").catch(() => null);
      } else {
        availabilityService.setCreatorOffline(uid).catch(() => null);
      }
    });
  }

  return updated;
};

// Mark the moment media actually connected (both sides joined the channel and
// audio/video is flowing). Billing runs from HERE, not from accept. Idempotent
// — only the first call sets connectedAt; later calls and terminal calls no-op.
export const markCallConnected = async ({ callId, requesterId }) => {
  const call = await prisma.call.findUnique({
    where: { id: callId },
    // callType + rateSnapshotPerMinute are returned (on both the early-return
    // and the update path) so the socket layer can start per-minute billing
    // without a second query.
    select: {
      id: true,
      callerId: true,
      calleeId: true,
      callType: true,
      rateSnapshotPerMinute: true,
      status: true,
      connectedAt: true,
    },
  });
  if (!call) throw new ApiError(404, "Call not found");

  const isParticipant =
    call.callerId === requesterId || (call.calleeId && call.calleeId === requesterId);
  if (!isParticipant) throw new ApiError(403, "You are not a participant of this call");

  // Already timestamped, or the call already ended — nothing to do.
  if (call.connectedAt || TERMINAL_STATUSES.has(call.status)) return call;

  return prisma.call.update({
    where: { id: callId },
    data: { connectedAt: new Date() },
    select: CALL_PUBLIC_FIELDS,
  });
};

// GET /calls/history — calls where the user was caller or callee, newest first.
export const getCallHistoryForUser = async ({ userId, page = 1, limit = 20, callType }) => {
  const where = {
    OR: [{ callerId: userId }, { calleeId: userId }],
    ...(callType ? { callType } : {}),
  };
  const skip = (page - 1) * limit;

  const [total, calls] = await Promise.all([
    prisma.call.count({ where }),
    prisma.call.findMany({
      where,
      skip,
      take: limit,
      orderBy: { startedAt: "desc" },
      select: {
        ...CALL_PUBLIC_FIELDS,
        caller: { select: { id: true, name: true } },
        callee: { select: { id: true, name: true } },
      },
    }),
  ]);

  // Attach the ledger-accurate points this user actually spent (as viewer) or
  // earned (as creator) on each call. The wallet ledger is the source of truth,
  // so history matches the wallet exactly — instead of re-estimating from
  // duration × rate. `billedPoints` is the absolute total; null means there are
  // no ledger rows (a legacy pre-wallet call), letting the client fall back to
  // the old estimate for those.
  const wallet = await walletService.getOrCreateWallet(userId);
  const callIds = calls.map((c) => c.id);
  let billedByCall = new Map();
  if (callIds.length > 0) {
    const sums = await prisma.walletTransaction.groupBy({
      by: ["callId"],
      where: { walletId: wallet.id, callId: { in: callIds } },
      _sum: { amount: true },
    });
    billedByCall = new Map(sums.map((s) => [s.callId, Math.abs(s._sum.amount || 0)]));
  }
  const callsWithBilling = calls.map((c) => ({
    ...c,
    billedPoints: billedByCall.has(c.id) ? billedByCall.get(c.id) : null,
  }));

  return { total, page, limit, totalPages: Math.ceil(total / limit), calls: callsWithBilling };
};

// Fetch currently active livestream for a creator so viewers can join even
// after page refresh (when they missed the socket "stream:started" event).
export const getActiveLivestreamForCreator = async ({ creatorUserId }) => {
  const call = await prisma.call.findFirst({
    where: {
      callerId: creatorUserId,
      callType: "LIVESTREAM",
      status: { in: ["INITIATED", "LIVE"] },
    },
    orderBy: { startedAt: "desc" },
    select: CALL_PUBLIC_FIELDS,
  });

  return call;
};

// Cleans up orphaned 1:1 calls left in non-terminal states across a server restart.
export const cleanupStalePrivateCallsOnBoot = async () => {
  const result = await prisma.call.updateMany({
    where: {
      callType: { in: ["PRIVATE_CALL", "AUDIO_CALL"] },
      status: { in: ["INITIATED", "RINGING", "ACCEPTED"] },
    },
    data: {
      status: "ENDED",
      endedAt: new Date(),
    },
  });
  return result.count;
};

// Used by the socket layer on disconnect — find any in-progress call for this
// user and force-end it so the other side gets a clean signal.
export const endActiveCallsForUser = async (userId) => {
  const active = await prisma.call.findMany({
    where: {
      OR: [{ callerId: userId }, { calleeId: userId }],
      status: { in: ["INITIATED", "RINGING", "ACCEPTED", "LIVE"] },
    },
    select: { id: true, callerId: true, calleeId: true, callType: true, channelName: true, status: true },
  });

  await Promise.all(
    active.map((c) =>
      updateCallStatus({
        callId: c.id,
        requesterId: userId,
        status: c.status === "LIVE" ? "ENDED" : c.status === "ACCEPTED" ? "ENDED" : "CANCELLED",
      }).catch(() => null) // swallow — best-effort cleanup
    )
  );
  return active;
};
