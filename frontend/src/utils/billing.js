// Per-call points actually spent (viewer) or earned (creator). The server now
// returns `billedPoints` straight from the wallet ledger — the real points that
// changed hands — so history and "Total earned" match the wallet exactly.
//
// `billedPoints` is null only for legacy calls that predate the wallet ledger;
// for those we fall back to the old estimate (proportional minutes × the rate
// locked in at call time, rounded to a whole point).
export function callPoints(call, profile) {
  if (call.billedPoints != null) return call.billedPoints;

  // --- Legacy fallback (pre-wallet calls only) ---
  const isAudio = call.callType === "AUDIO_CALL";
  const isBillable = call.callType === "PRIVATE_CALL" || isAudio;
  if (!isBillable || call.status !== "ENDED" || !(call.durationSec > 0)) return 0;

  const fallbackRate = isAudio ? profile?.audioRatePerMinute : profile?.ratePerMinute;
  const rate = Number(call.rateSnapshotPerMinute ?? fallbackRate ?? 0);
  return Math.round((call.durationSec / 60) * rate);
}

// Sum of whole-point earnings across all calls — matches "add up the rows".
export function totalCallPoints(calls, profile) {
  return (calls || []).reduce((sum, c) => sum + callPoints(c, profile), 0);
}

// Human-readable call length from seconds. Billing is now pro-rated to the
// second, so we show the REAL duration ("45s", "1m 05s") instead of rounding a
// few seconds up to a whole minute.
export function formatDuration(durationSec) {
  const total = Math.max(0, Math.floor(durationSec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
