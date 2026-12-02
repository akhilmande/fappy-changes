import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FiPhone,
  FiVideo,
  FiCreditCard,
  FiX,
  FiAlertCircle,
  FiCheck,
  FiPlusCircle,
  FiClock,
} from "react-icons/fi";
import { toastShown } from "../../features/ui/toastSlice";
import { fetchWallet, startTopUpPayment } from "../../features/wallet/walletSlice";
import { creatorApi } from "../../api/client";

function PrivateCallSelectionModal({
  isOpen,
  onClose,
  creator,
  initialCallType = "PRIVATE_CALL",
  onConfirm,
}) {
  const dispatch = useDispatch();
  const token = useSelector((state) => state.auth.token);
  const user = useSelector((state) => state.auth.user);
  const balance = useSelector((state) => state.wallet.balance);

  const [selectedType, setSelectedType] = useState(initialCallType);
  const [rates, setRates] = useState({
    ratePerMinute: creator?.ratePerMinute ?? null,
    audioRatePerMinute: creator?.audioRatePerMinute ?? null,
  });
  const [loadingRates, setLoadingRates] = useState(false);
  const [buyingPoints, setBuyingPoints] = useState(false);

  // Sync initial type when opening
  useEffect(() => {
    if (isOpen) {
      setSelectedType(initialCallType || "PRIVATE_CALL");
      if (token) {
        dispatch(fetchWallet());
      }
    }
  }, [isOpen, initialCallType, token, dispatch]);

  const creatorUserId = creator?.userId || creator?.id;

  // Fetch verified rates from backend if creator profile data is partial
  useEffect(() => {
    if (!isOpen || !creatorUserId) return;
    let cancelled = false;

    if (creator.ratePerMinute != null && creator.audioRatePerMinute != null) {
      setRates({
        ratePerMinute: Number(creator.ratePerMinute),
        audioRatePerMinute: Number(creator.audioRatePerMinute),
      });
      return;
    }

    setLoadingRates(true);
    creatorApi
      .publicProfile(token, creatorUserId)
      .then(({ data }) => {
        if (!cancelled && data?.data) {
          setRates({
            ratePerMinute: Number(data.data.ratePerMinute ?? 0),
            audioRatePerMinute: Number(data.data.audioRatePerMinute ?? 0),
          });
        }
      })
      .catch(() => {
        // Fall back to props if API fails
        if (!cancelled) {
          setRates({
            ratePerMinute: Number(creator.ratePerMinute ?? 0),
            audioRatePerMinute: Number(creator.audioRatePerMinute ?? 0),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRates(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, creator, creatorUserId, token]);

  if (!isOpen || !creator) return null;

  const currentBalance = Number(balance ?? 0);
  const videoRate = rates.ratePerMinute != null ? Math.ceil(Number(rates.ratePerMinute)) : 0;
  const audioRate = rates.audioRatePerMinute != null ? Math.ceil(Number(rates.audioRatePerMinute)) : 0;

  const hasAudioSupport = rates.audioRatePerMinute != null && audioRate >= 0;
  const hasVideoSupport = rates.ratePerMinute != null && videoRate >= 0;

  // Selected rate
  const activeRate = selectedType === "AUDIO_CALL" ? audioRate : videoRate;
  const isAffordable = activeRate <= 0 || currentBalance >= activeRate;
  const estimatedMins = activeRate > 0 ? Math.floor(currentBalance / activeRate) : "Unlimited";

  const handleBuyPoints = () => {
    const pointsInput = window.prompt("How many points would you like to buy? (1 point = ₹1)", "100");
    if (!pointsInput) return;
    const points = Number.parseInt(pointsInput, 10);
    if (!Number.isInteger(points) || points <= 0) {
      dispatch(toastShown({ type: "error", message: "Enter a positive whole number of points." }));
      return;
    }

    const mobile = (window.prompt("Enter your 10-digit mobile number for the payment:", "") || "").trim();
    if (!/^\d{10}$/.test(mobile)) {
      dispatch(toastShown({ type: "error", message: "A valid 10-digit mobile number is required." }));
      return;
    }

    setBuyingPoints(true);
    dispatch(startTopUpPayment({ points, mobile }))
      .unwrap()
      .then(({ paymentUrl, orderId }) => {
        sessionStorage.setItem("pending_topup_order", orderId);
        window.location.assign(paymentUrl);
      })
      .catch((err) => {
        dispatch(
          toastShown({
            type: "error",
            message: typeof err === "string" ? err : "Could not start payment",
          })
        );
      })
      .finally(() => setBuyingPoints(false));
  };

  const handleContinue = () => {
    if (!isAffordable) {
      dispatch(
        toastShown({
          type: "warning",
          message: `Insufficient points. You need at least ${activeRate} pts to start this call.`,
        })
      );
      return;
    }
    onConfirm(selectedType);
  };

  const creatorName = creator.name || creator.user?.name || "Creator";
  const avatarUrl =
    creator.avatarUrl ||
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(creatorName)}&background=8d5bff&color=fff`;

  // Portal to document.body so parent card hover transforms / overflow-hidden
  // (e.g. CreatorDiscoveryCard on desktop /fan/online) can't clip `fixed inset-0`.
  return createPortal(
    <div
      className="fixed inset-0 z-[1060] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full overflow-hidden bg-slate-200 ring-2 ring-purple-500/20 shrink-0">
              <img src={avatarUrl} alt={creatorName} className="w-full h-full object-cover" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Start a private call with {creatorName}
              </h2>
              <p className="text-xs text-[var(--muted-text)]">
                1:1 Private Call • Billed with points
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Call Type Selection Grid */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] block">
              Choose Call Type
            </label>

            <div className="grid grid-cols-2 gap-3">
              {/* Audio Call Option */}
              {hasAudioSupport && (
                <button
                  type="button"
                  onClick={() => setSelectedType("AUDIO_CALL")}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[110px] ${
                    selectedType === "AUDIO_CALL"
                      ? "border-emerald-500 bg-emerald-500/10 shadow-sm ring-1 ring-emerald-500/30"
                      : "border-[var(--border-main)] bg-[var(--surface-soft)] hover:border-emerald-500/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                        selectedType === "AUDIO_CALL"
                          ? "bg-emerald-500 text-white"
                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      <FiPhone className="w-4 h-4" />
                    </div>
                    {selectedType === "AUDIO_CALL" && (
                      <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs">
                        <FiCheck className="stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-sm font-bold text-[var(--text-primary)] block">
                      Audio Call
                    </span>
                    <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {audioRate > 0 ? `${audioRate} pts/min` : "Free"}
                    </span>
                  </div>
                </button>
              )}

              {/* Video Call Option */}
              {hasVideoSupport && (
                <button
                  type="button"
                  onClick={() => setSelectedType("PRIVATE_CALL")}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[110px] ${
                    selectedType === "PRIVATE_CALL"
                      ? "border-purple-500 bg-purple-500/10 shadow-sm ring-1 ring-purple-500/30"
                      : "border-[var(--border-main)] bg-[var(--surface-soft)] hover:border-purple-500/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                        selectedType === "PRIVATE_CALL"
                          ? "bg-purple-600 text-white"
                          : "bg-purple-500/15 text-purple-600 dark:text-purple-400"
                      }`}
                    >
                      <FiVideo className="w-4 h-4" />
                    </div>
                    {selectedType === "PRIVATE_CALL" && (
                      <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-xs">
                        <FiCheck className="stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-sm font-bold text-[var(--text-primary)] block">
                      Video Call
                    </span>
                    <span className="text-xs font-extrabold text-purple-600 dark:text-purple-400 block mt-0.5">
                      {videoRate > 0 ? `${videoRate} pts/min` : "Free"}
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Balance & Estimation Card */}
          <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <FiCreditCard className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[var(--muted-text)] block">
                    Current Balance
                  </span>
                  <span className="text-sm font-extrabold text-[var(--text-primary)]">
                    {currentBalance.toLocaleString()} pts
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleBuyPoints}
                disabled={buyingPoints}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs text-purple-600 dark:text-purple-400 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 transition cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <FiPlusCircle className="w-3.5 h-3.5" />
                <span>Buy Points</span>
              </button>
            </div>

            {/* Availability / Insufficient Points Alert */}
            {!isAffordable ? (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs">
                <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                <div className="space-y-1">
                  <span className="font-bold block">Insufficient Points</span>
                  <p className="text-[11px] text-red-500/90 leading-relaxed">
                    You need at least <strong className="font-bold">{activeRate} pts</strong> to start this{" "}
                    {selectedType === "AUDIO_CALL" ? "audio" : "video"} call. Your current balance is{" "}
                    <strong>{currentBalance} pts</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs text-[var(--muted-text)] pt-1 border-t border-[var(--border-main)]">
                <span className="flex items-center gap-1.5">
                  <FiClock className="w-3.5 h-3.5 text-purple-500" />
                  <span>Estimated talk time:</span>
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  ~{estimatedMins} {estimatedMins === 1 ? "minute" : "minutes"}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-[var(--border-main)] bg-[var(--surface-soft)]/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
          >
            Cancel
          </button>

          {!isAffordable ? (
            <button
              type="button"
              onClick={handleBuyPoints}
              disabled={buyingPoints}
              className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/20 transition cursor-pointer active:scale-95"
            >
              Buy Points
            </button>
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/20 transition cursor-pointer active:scale-95"
            >
              Continue ({activeRate > 0 ? `${activeRate} pts/min` : "Free"})
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default PrivateCallSelectionModal;
