import * as walletService from "./wallet.service.js";
import * as callsService from "./calls.service.js";
import * as availabilityService from "./availability.service.js";
import * as settingsService from "./settings.service.js";
import * as registry from "../sockets/registry.js";
import { getIO } from "../sockets/index.js";

// Pro-rated, per-second billing. The viewer pays only for the time actually
// used: at any elapsed point the total owed is `round(rate × seconds / 60)`
// whole points. We settle the newly-accrued whole points on a short interval
// (and once more when the call ends) so a few-seconds call costs a few seconds'
// worth — NOT a full minute. Charges are credited to the creator in the same
// atomic transfer. Only 1:1 calls are billed; livestreams are free.
//
// State lives in memory keyed by callId (single-server MVP). Each entry tracks
// how many whole points we've charged so far so every settle only debits the
// delta since the last one.

const SETTLE_INTERVAL_MS = 15_000; // settle + affordability check every 15s
const LOW_BALANCE_SECONDS = 30; // warn when <30s of balance remains

const active = new Map(); // callId -> { payerId, payeeId, ratePerMin, startMs, charged, interval, settling }

const emitToUser = (userId, event, payload) => {
  const io = getIO();
  registry.getSocketsForUser(userId).forEach((sid) => io.to(sid).emit(event, payload));
};

// Whole points owed for `seconds` of a call at `ratePerMin` points/minute.
// The first `freeSeconds` are on the house, so only the time beyond that window
// is billable. round() keeps the rest fair and monotonic: a few billable
// seconds rounds to 0, ~half a minute's worth rounds up to the first point.
const owedFor = (ratePerMin, seconds, freeSeconds = 0) =>
  Math.round((ratePerMin * Math.max(0, seconds - freeSeconds)) / 60);

// Begin billing a connected 1:1 call. Idempotent — call:connected can fire more
// than once, but we only run one settler per call. No upfront charge: with
// pro-rating, time hasn't been used yet at t=0.
//
// `freeSeconds` is the promotional window granted for this specific pairing
// (see callsService.freeSecondsFor) and `feePercent` the platform's cut, both
// resolved by the caller at connect time and then FROZEN for the call — an
// admin editing the settings mid-call must not change what this call costs.
export const startBilling = ({ callId, payerId, payeeId, ratePerMinute, freeSeconds = 0, feePercent = 0 }) => {
  const ratePerMin = Number(ratePerMinute ?? 0);
  if (!Number.isFinite(ratePerMin) || ratePerMin <= 0) return; // free creator
  if (active.has(callId)) return; // already billing

  const ctx = {
    payerId,
    payeeId,
    ratePerMin,
    freeSeconds: Math.max(0, Number(freeSeconds) || 0),
    feePercent: Math.max(0, Number(feePercent) || 0),
    startMs: Date.now(),
    charged: 0,
    interval: null,
    settling: false,
    freeNotified: false,
  };
  ctx.interval = setInterval(() => settle(callId, false), SETTLE_INTERVAL_MS);
  active.set(callId, ctx);

  // Tell both sides how long the free window runs so the in-call UI can show a
  // countdown and then switch to "charging" without polling anything.
  if (ctx.freeSeconds > 0) {
    const payload = { callId, freeSeconds: ctx.freeSeconds, startedAt: ctx.startMs };
    emitToUser(payerId, "call:free_period", payload);
    if (payeeId) emitToUser(payeeId, "call:free_period", payload);
  }
};

// Resolve the promotional free window + fee for a call about to be billed.
// Kept here so the socket handler stays a thin wire and both values are read
// from the same place at the same moment.
export const resolveBillingTerms = async ({ payerId, payeeId }) => {
  const [settings, freeSeconds] = await Promise.all([
    settingsService.getSettings(),
    callsService.freeSecondsFor({ viewerId: payerId, creatorId: payeeId }),
  ]);
  return { freeSeconds, feePercent: settings.platformFeePercent };
};

// Stop billing and do a FINAL pro-rated settlement for the trailing seconds
// since the last tick. Safe to call for a callId that was never billed.
export const stopBilling = (callId) => {
  const ctx = active.get(callId);
  if (!ctx) return;
  settle(callId, true);
};

const settle = async (callId, isFinal) => {
  const ctx = active.get(callId);
  if (!ctx || ctx.settling) return; // gone, or a tick is already in flight
  ctx.settling = true;

  try {
    const elapsedSec = Math.floor((Date.now() - ctx.startMs) / 1000);

    // Announce the moment the free window closes, so the UI can flip from
    // "free" to "charging" the instant it actually starts costing money.
    if (ctx.freeSeconds > 0 && !ctx.freeNotified && elapsedSec >= ctx.freeSeconds) {
      ctx.freeNotified = true;
      emitToUser(ctx.payerId, "call:free_period_ended", { callId });
      if (ctx.payeeId) emitToUser(ctx.payeeId, "call:free_period_ended", { callId });
    }

    const delta = owedFor(ctx.ratePerMin, elapsedSec, ctx.freeSeconds) - ctx.charged;

    if (delta > 0) {
      const result = await walletService.transferCallPoints({
        payerId: ctx.payerId,
        payeeId: ctx.payeeId,
        amount: delta,
        callId,
        feePercent: ctx.feePercent,
      });

      if (result === null) {
        // Can't cover the time just consumed → end the call now (unless this is
        // the final settle, where the call is already ending anyway).
        if (!isFinal) await endForInsufficientFunds({ callId, payerId: ctx.payerId });
        return;
      }

      ctx.charged += delta;
      const { payerBalance, payeeBalance } = result;
      emitToUser(ctx.payerId, "wallet:update", { balance: payerBalance });
      if (ctx.payeeId && payeeBalance !== null) {
        emitToUser(ctx.payeeId, "wallet:update", { balance: payeeBalance });
      }

      // Push the running per-call total to both sides so the in-call screen can
      // show live "Spent" (viewer) / "Earned" (creator) points. Same number for
      // both — the UI labels it by role.
      emitToUser(ctx.payerId, "call:billing", { callId, points: ctx.charged });
      if (ctx.payeeId) emitToUser(ctx.payeeId, "call:billing", { callId, points: ctx.charged });

      // Warn when less than ~30s of talk time remains at the current rate.
      const secondsLeft = (payerBalance * 60) / ctx.ratePerMin;
      if (!isFinal && secondsLeft <= LOW_BALANCE_SECONDS) {
        emitToUser(ctx.payerId, "wallet:low_balance", { balance: payerBalance, callId });
      }
    }
  } catch (err) {
    console.error("[billing] settle failed for call", callId, err.message);
  } finally {
    ctx.settling = false;
    if (isFinal) {
      if (ctx.interval) clearInterval(ctx.interval);
      active.delete(callId);
    }
  }
};

const endForInsufficientFunds = async ({ callId, payerId }) => {
  const ctx = active.get(callId);
  if (ctx?.interval) clearInterval(ctx.interval);
  active.delete(callId);

  try {
    const call = await callsService.updateCallStatus({
      callId,
      requesterId: payerId,
      status: "ENDED",
    });

    const io = getIO();
    [call.callerId, call.calleeId].forEach((uid) => {
      if (!uid) return;
      emitToUser(uid, "call:ended", {
        callId: call.id,
        endedBy: payerId,
        reason: "insufficient_balance",
        durationSec: call.durationSec,
        rateSnapshotPerMinute: call.rateSnapshotPerMinute,
      });
      if (registry.isUserConnected(uid)) {
        availabilityService
          .setCreatorStatus(uid, "online")
          .then(() => io.emit("availability:update", { userId: uid, status: "online", isOnline: true }))
          .catch(() => null);
      }
    });
  } catch (err) {
    // updateCallStatus throws if the call already ended elsewhere — benign.
    console.error("[billing] end-on-empty failed for call", callId, err.message);
  }
};
