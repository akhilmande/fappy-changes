import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FiDollarSign, FiX, FiCheck, FiHeart } from "react-icons/fi";
import { IoSparkles } from "react-icons/io5";
import { toastShown } from "../../features/ui/toastSlice";

const PRESET_AMOUNTS = [10, 25, 50, 100, 250];

function TipModal({ isOpen, onClose, creatorName = "Creator", creatorId }) {
  const dispatch = useDispatch();
  const { balance } = useSelector((state) => state.wallet);
  const [amount, setAmount] = useState(25);
  const [customAmount, setCustomAmount] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const activeAmount = customAmount ? Number(customAmount) : amount;

  const handleSendTip = () => {
    if (!activeAmount || activeAmount <= 0) {
      dispatch(toastShown({ type: "error", message: "Enter a valid tip amount." }));
      return;
    }

    if (balance < activeAmount) {
      dispatch(
        toastShown({
          type: "error",
          message: `Insufficient points (${balance} pts available). Top up your wallet to send this tip.`,
        })
      );
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      dispatch(
        toastShown({
          type: "success",
          message: `Sent ${activeAmount} points tip to ${creatorName}! Thank you for your support.`,
        })
      );
      onClose();
    }, 600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
          aria-label="Close"
        >
          <FiX className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-purple-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3 shadow-inner">
            <IoSparkles className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-[var(--text-primary)]">
            Send Tip to {creatorName}
          </h3>
          <p className="text-xs text-[var(--muted-text)] mt-1">
            Show your appreciation with a points tip directly to their wallet.
          </p>
          <div className="mt-2.5 px-3 py-1 rounded-full bg-[var(--surface-soft)] border border-[var(--border-main)] text-xs text-[var(--muted-text)] font-medium">
            Your Wallet: <span className="font-bold text-[var(--text-primary)]">{balance} pts</span>
          </div>
        </div>

        {/* Preset Amounts */}
        <div className="mb-4">
          <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-2">
            Select Amount (pts)
          </label>
          <div className="grid grid-cols-5 gap-2">
            {PRESET_AMOUNTS.map((pts) => {
              const isSelected = !customAmount && amount === pts;
              return (
                <button
                  key={pts}
                  type="button"
                  onClick={() => {
                    setAmount(pts);
                    setCustomAmount("");
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    isSelected
                      ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30 border-transparent"
                      : "bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] hover:border-purple-500/50"
                  }`}
                >
                  {pts}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Amount */}
        <div className="mb-4">
          <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
            Or Custom Amount
          </label>
          <div className="relative">
            <FiDollarSign className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
            <input
              type="number"
              min="1"
              max="10000"
              placeholder="e.g. 75"
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
            />
          </div>
        </div>

        {/* Message */}
        <div className="mb-6">
          <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
            Add a Personal Note (optional)
          </label>
          <input
            type="text"
            maxLength={100}
            placeholder="Love your content! Keep it up 🙌"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
          />
        </div>

        {/* Submit Button */}
        <button
          type="button"
          onClick={handleSendTip}
          disabled={submitting}
          className="w-full py-3 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-lg shadow-purple-600/25 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <FiHeart className="w-4 h-4 fill-white" />
          <span>{submitting ? "Sending..." : `Send ${activeAmount || 0} Points Tip`}</span>
        </button>
      </div>
    </div>
  );
}

export default TipModal;
