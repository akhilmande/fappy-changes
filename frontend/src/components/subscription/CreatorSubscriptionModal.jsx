import { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  FiX,
  FiCheck,
  FiShield,
  FiLock,
  FiAlertCircle,
  FiCalendar,
  FiStar,
} from "react-icons/fi";
import { subscriptionApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";

export default function CreatorSubscriptionModal({
  isOpen,
  onClose,
  creator,
  subscription,
  onSubscriptionUpdated,
}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);

  const [mobile, setMobile] = useState("");
  const [plans, setPlans] = useState([]);
  const [selectedPlanKey, setSelectedPlanKey] = useState("monthly");
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Fetch plans catalog
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    subscriptionApi
      .plans(token)
      .then(({ data }) => {
        if (!cancelled && data?.data?.plans) {
          setPlans(data.data.plans);
          if (data.data.plans[0]) {
            setSelectedPlanKey(data.data.plans[0].key);
          }
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [isOpen, token]);

  if (!isOpen || !creator) return null;

  const isOwnCreatorAccount = Boolean(
    user?.id && (creator.id === user.id || creator.userId === user.id)
  );
  const isSubscribed = Boolean(subscription?.isActive);
  const isCancelled = subscription?.status === "CANCELLED";
  const selectedPlan =
    plans.find((p) => p.key === selectedPlanKey) ||
    plans[0] || {
      key: "monthly",
      label: "Monthly Pass",
      price: 499,
      periodDays: 30,
      description: "Full access to exclusive posts, media & VIP direct connection.",
    };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!token) {
      navigate("/login");
      return;
    }

    if (isOwnCreatorAccount) {
      dispatch(
        toastShown({
          type: "warning",
          message: "You cannot purchase a VIP pass to your own creator account.",
        })
      );
      return;
    }

    const cleanMobile = mobile.trim().replace(/\D/g, "");
    if (!/^\d{10}$/.test(cleanMobile)) {
      dispatch(
        toastShown({
          type: "error",
          message: "Please enter a valid 10-digit mobile number for UPI payment.",
        })
      );
      return;
    }

    setLoading(true);
    try {
      const { data } = await subscriptionApi.subscribe(token, {
        creatorId: creator.id,
        planKey: selectedPlan.key,
        mobile: cleanMobile,
      });

      const orderData = data.data;
      if (orderData?.paymentUrl && orderData?.orderId) {
        // Stash pending order id for /payment/verify redirect recovery
        sessionStorage.setItem("pending_topup_order", orderData.orderId);
        window.location.assign(orderData.paymentUrl);
      } else {
        throw new Error("Payment gateway did not return a checkout URL.");
      }
    } catch (err) {
      setLoading(false);
      dispatch(
        toastShown({
          type: "error",
          message:
            err.response?.data?.message ||
            err.message ||
            "Could not initiate subscription checkout.",
        })
      );
    }
  };

  const handleCancelSubscription = async () => {
    if (!token) return;
    setCancelling(true);
    try {
      const { data } = await subscriptionApi.cancel(token, {
        creatorId: creator.id,
      });

      dispatch(
        toastShown({
          type: "success",
          message:
            "Subscription cancelled. You retain full VIP access until your current period ends.",
        })
      );

      if (onSubscriptionUpdated) {
        onSubscriptionUpdated(data.data);
      }
      setShowCancelConfirm(false);
      onClose();
    } catch (err) {
      dispatch(
        toastShown({
          type: "error",
          message:
            err.response?.data?.message ||
            err.message ||
            "Failed to cancel subscription.",
        })
      );
    } finally {
      setCancelling(false);
    }
  };

  const formatPeriodEnd = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-[var(--surface-card,#ffffff)] dark:bg-zinc-900 border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4.5 border-b border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 bg-gradient-to-r from-purple-500/5 via-indigo-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full overflow-hidden ring-2 ring-purple-500/30">
              <img
                src={
                  creator.avatarUrl ||
                  creator.profilePicture ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    creator.name
                  )}&background=8b5cf6&color=fff`
                }
                alt={creator.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary,#09090b)] dark:text-zinc-100 flex items-center gap-1.5">
                <span>{creator.name}</span>
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-purple-600 text-white text-[9px]">
                  ✓
                </span>
              </h3>
              <p className="text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                VIP Creator Membership
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Own Creator Account View */}
          {isOwnCreatorAccount ? (
            <div className="py-6 px-4 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center">
                <FiAlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-bold text-base text-[var(--text-primary,#09090b)] dark:text-zinc-100">
                  Your Creator Profile
                </h4>
                <p className="text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
                  You are currently logged in as {creator.name}. Creators cannot purchase VIP passes or subscribe to their own account.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : isSubscribed ? (
            <div className="space-y-4">
              <div className="p-4.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <FiStar className="w-3.5 h-3.5 fill-current" />
                    {isCancelled ? "Subscription Ending" : "VIP Active"}
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300">
                    {subscription.planKey || "Monthly"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-primary,#09090b)] dark:text-zinc-200 leading-relaxed">
                  {isCancelled
                    ? `Your VIP access continues until ${formatPeriodEnd(
                        subscription.currentPeriodEnd
                      )}. It will not renew automatically.`
                    : `You have full VIP subscriber access to all exclusive content from ${creator.name}.`}
                </p>
                <div className="flex items-center gap-2 pt-1 text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                  <FiCalendar className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    Valid through:{" "}
                    <strong className="text-[var(--text-primary,#09090b)] dark:text-zinc-100">
                      {formatPeriodEnd(subscription.currentPeriodEnd)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Cancel Confirmation View */}
              {showCancelConfirm ? (
                <div className="p-4 rounded-2xl border border-red-500/25 bg-red-500/5 space-y-3">
                  <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                    <FiAlertCircle className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-bold">
                      Cancel automatic renewal?
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                    You won't be charged again and you keep access until{" "}
                    {formatPeriodEnd(subscription.currentPeriodEnd)}.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={handleCancelSubscription}
                      className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {cancelling ? "Cancelling…" : "Yes, Cancel Renewal"}
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => setShowCancelConfirm(false)}
                      className="py-2 px-3 rounded-xl border border-[var(--border-main,#e4e4e7)] dark:border-zinc-700 text-xs font-semibold text-[var(--text-primary,#09090b)] dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                    >
                      Keep Active
                    </button>
                  </div>
                </div>
              ) : !isCancelled ? (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(true)}
                    className="w-full py-2.5 px-4 rounded-xl border border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold transition cursor-pointer"
                  >
                    Cancel Subscription Renewal
                  </button>
                </div>
              ) : (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(false)}
                    className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                    onClick={() => {
                      // Allow re-subscribing / renewing
                      subscription.isActive = false;
                    }}
                  >
                    Renew Subscription (Extend Access)
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Checkout View */
            <form onSubmit={handleCheckout} className="space-y-4">
              {/* Selected Plan Card */}
              <div className="p-4.5 rounded-2xl border-2 border-purple-600/30 bg-purple-500/5 dark:bg-purple-950/20 space-y-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block mb-0.5">
                      {selectedPlan.label || "Monthly Pass"}
                    </span>
                    <h4 className="text-xl font-extrabold text-[var(--text-primary,#09090b)] dark:text-zinc-100">
                      ₹{selectedPlan.price}
                      <span className="text-xs font-normal text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                        {" "}
                        / {selectedPlan.periodDays || 30} days
                      </span>
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/50 px-2.5 py-1 rounded-full">
                    VIP Pass
                  </span>
                </div>

                <p className="text-xs text-[var(--muted-text,#71717a)] dark:text-zinc-300 leading-relaxed">
                  {selectedPlan.description ||
                    `Direct subscription to ${creator.name}. Unlock all locked content and posts.`}
                </p>

                {/* Benefits List */}
                <div className="pt-2 border-t border-purple-500/15 space-y-1.5 text-xs text-[var(--text-primary,#09090b)] dark:text-zinc-200">
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] shrink-0 font-bold">
                      ✓
                    </span>
                    <span>Unlock all locked photos & videos by {creator.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] shrink-0 font-bold">
                      ✓
                    </span>
                    <span>VIP Member badge on {creator.name}'s profile</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] shrink-0 font-bold">
                      ✓
                    </span>
                    <span>Direct priority messaging & interaction</span>
                  </div>
                </div>
              </div>

              {/* Mobile Input Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--text-primary,#09090b)] dark:text-zinc-200">
                  Mobile Number <span className="text-purple-600">*</span>
                  <span className="text-[11px] font-normal text-[var(--muted-text,#71717a)] dark:text-zinc-400 ml-1">
                    (Required for UPI checkout)
                  </span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="Enter 10-digit mobile number"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) =>
                      setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 bg-[var(--surface-main,#ffffff)] dark:bg-zinc-800 text-sm text-[var(--text-primary,#09090b)] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                    required
                  />
                </div>
              </div>

              {/* Payment Summary */}
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-[var(--border-main,#e4e4e7)] dark:border-zinc-800 text-xs space-y-1.5">
                <div className="flex justify-between text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                  <span>Subscription Plan</span>
                  <span>{selectedPlan.label || "Monthly"}</span>
                </div>
                <div className="flex justify-between text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                  <span>Duration</span>
                  <span>{selectedPlan.periodDays || 30} Days</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[var(--text-primary,#09090b)] dark:text-zinc-100 pt-1.5 border-t border-[var(--border-main,#e4e4e7)] dark:border-zinc-700">
                  <span>Total Amount</span>
                  <span className="text-purple-600 dark:text-purple-400">
                    ₹{selectedPlan.price}
                  </span>
                </div>
              </div>

              {/* Security Badge */}
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--muted-text,#71717a)] dark:text-zinc-400">
                <FiShield className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  100% Secure UPI Payment. Instant Access upon completion.
                </span>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={loading || mobile.length !== 10}
                className="w-full py-3 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-purple-600/25 transition cursor-pointer active:scale-[0.98] flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Preparing Payment…</span>
                  </>
                ) : (
                  <>
                    <FiLock className="w-4 h-4" />
                    <span>Pay ₹{selectedPlan.price} & Subscribe</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
