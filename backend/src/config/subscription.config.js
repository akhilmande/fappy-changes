// Platform-wide subscription catalog. ONE flat subscription unlocks all premium
// content and features across the platform (no PPV). Prices are in the same
// real-money currency the payment gateway charges for wallet top-ups.
//
// Renewal is manual (fixed period): each successful payment grants `periodDays`
// of access. Admin-editable pricing/plans is intentionally NOT here yet — that
// arrives with the global feature-toggles/settings feature. For now the catalog
// is static config, with the monthly price overridable via env for staging.
//
// The array shape already supports multiple tiers (e.g. quarterly/annual): add
// entries and they surface through GET /subscription/plans automatically.

export const SUBSCRIPTION_PLANS = [
  {
    key: "monthly",
    label: "Monthly",
    price: Number(process.env.SUBSCRIPTION_MONTHLY_PRICE ?? 499),
    periodDays: 30,
    description: "Full access to all premium content, calls, streams and chat for 30 days.",
  },
];

export const DEFAULT_PLAN_KEY = "monthly";

export const getPlan = (key) =>
  SUBSCRIPTION_PLANS.find((p) => p.key === key) || null;
