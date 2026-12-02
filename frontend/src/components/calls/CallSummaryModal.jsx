import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  FiCheckCircle,
  FiClock,
  FiCreditCard,
  FiMessageSquare,
  FiUser,
  FiList,
  FiX,
} from "react-icons/fi";
import { callSummaryCleared } from "../../features/calls/callsSlice";

const formatDuration = (totalSeconds) => {
  const m = Math.floor((totalSeconds || 0) / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor((totalSeconds || 0) % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
};

function CallSummaryModal() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const summary = useSelector((state) => state.calls.callSummary);
  const user = useSelector((state) => state.auth.user);

  if (!summary) return null;

  const isCreator = user?.role === "creator";
  const durationText = formatDuration(summary.durationSec);
  const points = summary.points ?? 0;
  const peerName = summary.peerName || "Creator";
  const peerId = summary.peerUserId;

  const handleClose = () => {
    dispatch(callSummaryCleared());
  };

  const handleBackToCreator = () => {
    dispatch(callSummaryCleared());
    if (peerId) {
      navigate(`/creators/${peerId}`);
    } else {
      navigate(isCreator ? "/creator" : "/fan");
    }
  };

  const handleMessage = () => {
    dispatch(callSummaryCleared());
    if (peerId) {
      navigate(`/messages`);
    } else {
      navigate("/messages");
    }
  };

  const handleHistory = () => {
    dispatch(callSummaryCleared());
    navigate(isCreator ? "/creator/history" : "/fan/history");
  };

  return (
    <div
      className="fixed inset-0 z-[1060] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-6 sm:p-7 shadow-2xl text-[var(--text-primary)] space-y-6">
        {/* Close Icon */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
          aria-label="Close"
        >
          <FiX className="w-5 h-5" />
        </button>

        {/* Top Header Badge */}
        <div className="text-center space-y-2 pt-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shadow-xs">
            <FiCheckCircle className="w-8 h-8 stroke-[2.5]" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">Call Completed</h2>
          <p className="text-xs text-[var(--muted-text)]">
            Your private 1:1 video session has ended.
          </p>
        </div>

        {/* Participant & Metrics Card */}
        <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-main)]">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-200 ring-2 ring-purple-500/30">
              <img
                src={
                  summary.peerAvatar ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    peerName
                  )}&background=7c3aed&color=fff`
                }
                alt={peerName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <span className="text-2xs uppercase tracking-wider text-[var(--muted-text)] font-semibold block">
                {isCreator ? "Caller / Fan" : "Creator"}
              </span>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                {peerName}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[var(--surface-main)] border border-[var(--border-main)]">
              <span className="text-2xs text-[var(--muted-text)] font-semibold flex items-center justify-center gap-1 mb-1">
                <FiClock className="w-3.5 h-3.5 text-purple-500" />
                <span>Duration</span>
              </span>
              <span className="text-base font-extrabold text-[var(--text-primary)] font-mono">
                {durationText}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--surface-main)] border border-[var(--border-main)]">
              <span className="text-2xs text-[var(--muted-text)] font-semibold flex items-center justify-center gap-1 mb-1">
                <FiCreditCard className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isCreator ? "Earned" : "Total Cost"}</span>
              </span>
              <span className="text-base font-extrabold text-purple-600 dark:text-purple-400">
                {points.toLocaleString()} pts
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          {peerId && !isCreator && (
            <button
              type="button"
              onClick={handleBackToCreator}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white flex items-center justify-center gap-2 transition shadow-md shadow-purple-600/20 cursor-pointer active:scale-95"
            >
              <FiUser className="w-4 h-4" />
              <span>Back to Creator Profile</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleMessage}
              className="py-2.5 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <FiMessageSquare className="w-4 h-4 text-purple-500" />
              <span>Message</span>
            </button>

            <button
              type="button"
              onClick={handleHistory}
              className="py-2.5 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <FiList className="w-4 h-4 text-emerald-500" />
              <span>Call History</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-full py-2 text-xs font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer text-center"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallSummaryModal;
