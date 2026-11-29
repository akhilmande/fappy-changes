import { useEffect, useState, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiCheckCircle,
  FiStar,
  FiCalendar,
  FiAlertCircle,
  FiExternalLink,
  FiLayers,
  FiCheck,
  FiArrowRight,
} from "react-icons/fi";
import { subscriptionApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";

const formatDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

function FanSubscription() {
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);

  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  const loadSubscriptions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { data } = await subscriptionApi.mine(token);
      setSubscriptions(data?.data?.subscriptions || []);
    } catch (err) {
      console.warn("Could not load user subscriptions:", err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const handleCancel = async (sub) => {
    if (!token || !sub?.id) return;
    setCancellingId(sub.id);
    try {
      await subscriptionApi.cancel(token, {
        subscriptionId: sub.id,
        creatorId: sub.creatorId,
      });

      dispatch(
        toastShown({
          type: "success",
          message:
            "Subscription renewal cancelled. You keep full VIP access until the current period expires.",
        })
      );
      loadSubscriptions();
    } catch (err) {
      dispatch(
        toastShown({
          type: "error",
          message:
            err.response?.data?.message ||
            err.message ||
            "Could not cancel subscription.",
        })
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-main,#e4e4e7)] dark:border-zinc-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary,#09090b)] dark:text-zinc-100 flex items-center gap-2">
            <FiStar className="text-purple-600 dark:text-purple-400 w-6 h-6 fill-current" />
            <span>My Subscriptions</span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted-text,#71717a)] dark:text-zinc-400 mt-1">
            Manage your active VIP creator memberships and billing access.
          </p>
        </div>
        <Link
          to="/fan"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 transition no-underline self-start sm:self-auto"
        >
          <span>Explore Creators</span>
          <FiArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Subscriptions List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 bg-[var(--surface-card,#ffffff)] dark:bg-zinc-900 animate-pulse"
            />
          ))}
        </div>
      ) : subscriptions.length > 0 ? (
        <div className="space-y-4">
          {subscriptions.map((sub) => {
            const isCancelled = sub.status === "CANCELLED";
            const isExpired = sub.status === "EXPIRED" || !sub.isActive;
            const creator = sub.creator || {
              id: sub.creatorId,
              name: "Creator",
              avatarUrl: null,
            };

            return (
              <div
                key={sub.id}
                className="p-5 sm:p-6 rounded-2xl border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 bg-[var(--surface-card,#ffffff)] dark:bg-zinc-900 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 transition hover:border-purple-500/30"
              >
                {/* Creator & Plan Details */}
                <div className="flex items-start gap-4">
                  <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0 ring-2 ring-purple-500/20 bg-zinc-100 dark:bg-zinc-800">
                    <img
                      src={
                        creator.avatarUrl ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          creator.name || "C"
                        )}&background=8b5cf6&color=fff`
                      }
                      alt={creator.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={sub.creatorId ? `/creators/${sub.creatorId}` : "#"}
                        className="text-base font-bold text-[var(--text-primary,#09090b)] dark:text-zinc-100 hover:text-purple-600 transition no-underline flex items-center gap-1.5"
                      >
                        <span>{creator.name}</span>
                        <FiExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                      </Link>
                      <span
                        className={`text-2xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          sub.isActive
                            ? isCancelled
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        {isExpired
                          ? "Expired"
                          : isCancelled
                          ? "Ending Soon"
                          : "VIP Active"}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                      Plan:{" "}
                      <strong className="text-[var(--text-primary,#09090b)] dark:text-zinc-200">
                        {sub.planKey ? sub.planKey.toUpperCase() : "MONTHLY"} VIP MEMBERSHIP
                      </strong>
                    </p>

                    <div className="flex items-center gap-4 text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400 pt-1">
                      <span className="flex items-center gap-1">
                        <FiCalendar className="w-3.5 h-3.5 text-purple-500" />
                        <span>
                          {isCancelled
                            ? "Access until: "
                            : "Renews on / Expires: "}
                          <strong className="text-[var(--text-primary,#09090b)] dark:text-zinc-200">
                            {formatDate(sub.currentPeriodEnd)}
                          </strong>
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end pt-3 sm:pt-0 border-t sm:border-t-0 border-[var(--border-main,#e4e4e7)] dark:border-zinc-800">
                  {sub.creatorId && (
                    <Link
                      to={`/creators/${sub.creatorId}`}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-main,#e4e4e7)] dark:border-zinc-700 text-[var(--text-primary,#09090b)] dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition no-underline"
                    >
                      View Profile
                    </Link>
                  )}

                  {sub.isActive && !isCancelled && (
                    <button
                      type="button"
                      disabled={cancellingId === sub.id}
                      onClick={() => handleCancel(sub)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-red-500/25 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition cursor-pointer disabled:opacity-50"
                    >
                      {cancellingId === sub.id ? "Cancelling…" : "Cancel Renewal"}
                    </button>
                  )}

                  {isExpired && sub.creatorId && (
                    <Link
                      to={`/creators/${sub.creatorId}`}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition no-underline"
                    >
                      Renew
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="p-10 sm:p-14 rounded-3xl border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 bg-[var(--surface-card,#ffffff)] dark:bg-zinc-900 text-center shadow-xs space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <FiLayers className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary,#09090b)] dark:text-zinc-100">
              No Active Creator Subscriptions
            </h3>
            <p className="text-xs sm:text-sm text-[var(--muted-text,#71717a)] dark:text-zinc-400 max-w-md mx-auto">
              Subscribe directly to creators to unlock their subscriber-only feed posts, exclusive photos, videos, and VIP status.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/fan"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-purple-600 hover:bg-purple-700 text-white transition shadow-sm shadow-purple-600/20 no-underline cursor-pointer"
            >
              <span>Discover Creators</span>
              <FiArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Subscription Benefits Infobox */}
      <div className="p-5 rounded-2xl border border-purple-500/20 bg-purple-50/50 dark:bg-purple-950/10 space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
          <FiCheckCircle className="w-4 h-4 text-purple-600" />
          <span>How Creator Subscriptions Work</span>
        </h4>
        <div className="grid sm:grid-cols-3 gap-3 text-xs text-[var(--text-primary,#09090b)] dark:text-zinc-300">
          <div className="p-3 rounded-xl bg-[var(--surface-card,#ffffff)] dark:bg-zinc-800/80 border border-purple-500/10">
            <strong className="block mb-1 text-purple-600 dark:text-purple-400">1. Creator-Direct</strong>
            <span>Each subscription belongs directly to that specific creator. Your membership goes directly to supporting their work.</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--surface-card,#ffffff)] dark:bg-zinc-800/80 border border-purple-500/10">
            <strong className="block mb-1 text-purple-600 dark:text-purple-400">2. Instant Unlock</strong>
            <span>All locked posts, photos, and livestreams published by the creator unlock immediately upon verified payment.</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--surface-card,#ffffff)] dark:bg-zinc-800/80 border border-purple-500/10">
            <strong className="block mb-1 text-purple-600 dark:text-purple-400">3. Full Control</strong>
            <span>Cancel automatic renewal at any time. You keep full VIP access through the end of your billing cycle.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default FanSubscription;
