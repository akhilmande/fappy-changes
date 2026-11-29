import prisma from "../config/prisma.js";
import ApiError from "../utils/apiError.js";

// Runtime platform settings, editable from the admin panel.
//
// The DB holds only the keys an admin has actually changed; everything else
// falls back to the defaults below. That means a fresh install works with no
// seeding, and adding a new knob needs no migration — just an entry here.
//
// Values are read on hot paths (every stream token, every billing settle), so
// they're cached in-process for a few seconds. A single-server MVP makes that
// safe; when we scale horizontally this becomes a Redis-backed cache with a
// pub/sub bust (the same swap noted in sockets/registry.js).

export const SETTING_DEFS = {
  // How long a non-subscriber may watch any livestream before the paywall.
  streamPreviewSeconds: { default: 30, min: 0, max: 3600, label: "Free livestream preview (seconds)" },
  // Free talk time granted on a viewer's FIRST connected call with each
  // creator. Billing only starts once this window has elapsed.
  callFreeSeconds: { default: 60, min: 0, max: 3600, label: "Free call time per creator (seconds)" },
  // Share of every call charge the platform keeps; the creator receives the
  // remainder. 0 = creators keep everything.
  platformFeePercent: { default: 20, min: 0, max: 90, label: "Platform fee on calls (%)" },
};

const CACHE_MS = 5_000;
let cache = null;
let cachedAt = 0;

const coerce = (key, raw) => {
  const def = SETTING_DEFS[key];
  const n = Number(raw);
  if (!Number.isFinite(n)) return def.default;
  return Math.min(Math.max(Math.round(n), def.min), def.max);
};

// All settings, defaults merged with whatever the admin has overridden.
export const getSettings = async () => {
  if (cache && Date.now() - cachedAt < CACHE_MS) return cache;

  const rows = await prisma.platformSetting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  const merged = {};
  for (const key of Object.keys(SETTING_DEFS)) {
    merged[key] = key in stored ? coerce(key, stored[key]) : SETTING_DEFS[key].default;
  }

  cache = merged;
  cachedAt = Date.now();
  return merged;
};

// One setting, by key. Convenience for the hot paths.
export const getSetting = async (key) => (await getSettings())[key];

// Drop the cache — called after a write so the next read is fresh.
export const bustCache = () => {
  cache = null;
  cachedAt = 0;
};

// Apply an admin's changes. Unknown keys are rejected rather than silently
// stored, so a typo can't create a dead row that looks like a real setting.
// Returns { before, after } for the audit trail.
export const updateSettings = async (patch) => {
  const keys = Object.keys(patch || {});
  if (keys.length === 0) throw new ApiError(400, "No settings provided");

  for (const key of keys) {
    if (!(key in SETTING_DEFS)) throw new ApiError(400, `Unknown setting: ${key}`);
    const n = Number(patch[key]);
    const { min, max } = SETTING_DEFS[key];
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new ApiError(400, `${key} must be a number between ${min} and ${max}`);
    }
  }

  const before = await getSettings();

  await prisma.$transaction(
    keys.map((key) =>
      prisma.platformSetting.upsert({
        where: { key },
        create: { key, value: String(Math.round(Number(patch[key]))) },
        update: { value: String(Math.round(Number(patch[key]))) },
      }),
    ),
  );

  bustCache();
  const after = await getSettings();
  return { before, after };
};

// The subset the client is allowed to see. The fee percentage is deliberately
// withheld — it's commercial information, and no UI needs it.
export const getPublicSettings = async () => {
  const s = await getSettings();
  return {
    streamPreviewSeconds: s.streamPreviewSeconds,
    callFreeSeconds: s.callFreeSeconds,
  };
};

// Settings plus their bounds/labels, for rendering the admin form.
export const describeSettings = async () => {
  const values = await getSettings();
  return Object.entries(SETTING_DEFS).map(([key, def]) => ({
    key,
    value: values[key],
    default: def.default,
    min: def.min,
    max: def.max,
    label: def.label,
  }));
};
