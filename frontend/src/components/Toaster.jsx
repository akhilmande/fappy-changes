import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toastShown, toastDismissed } from "../features/ui/toastSlice";
import { callsErrorCleared } from "../features/calls/callsSlice";

const AUTO_DISMISS_MS = 5000;

const ICONS = {
  error: "⚠️",
  success: "✅",
  warning: "⏳",
  info: "ℹ️",
};

// A single toast — owns its own auto-dismiss timer so each entry disappears
// 5s after it appears (independent of the others).
function ToastItem({ toast, onDismiss }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  return (
    <div className={`toast toast--${toast.type}`} role="status">
      <span className="toast-icon" aria-hidden="true">{ICONS[toast.type] || ICONS.info}</span>
      <span className="toast-message">{toast.message}</span>
      <button
        type="button"
        className="toast-close"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

// Global toast host. Mounted once at the app root. Besides rendering the toast
// queue, it bridges the pre-existing notification channels into toasts:
//   - state.calls.error    → error toast (covers insufficient balance, declined,
//                            cancelled, disconnected, "ran out of points", etc.)
//   - state.wallet.lowBalance → one warning toast when funds dip below a minute.
function Toaster() {
  const dispatch = useDispatch();
  const items = useSelector((state) => state.toast.items);
  const callsError = useSelector((state) => state.calls.error);
  const lowBalance = useSelector((state) => state.wallet.lowBalance);
  const lowWarnedRef = useRef(false);

  // Surface any call error as a toast, then clear the source so it doesn't
  // re-fire. This is what makes the insufficient-balance message actually show.
  useEffect(() => {
    if (callsError) {
      dispatch(toastShown({ type: "error", message: callsError }));
      dispatch(callsErrorCleared());
    }
  }, [callsError, dispatch]);

  // Warn once each time the balance crosses into "low" (reset when topped up).
  useEffect(() => {
    if (lowBalance && !lowWarnedRef.current) {
      lowWarnedRef.current = true;
      dispatch(
        toastShown({
          type: "warning",
          message: "Low balance — top up now or the call will end soon.",
        })
      );
    } else if (!lowBalance) {
      lowWarnedRef.current = false;
    }
  }, [lowBalance, dispatch]);

  if (items.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite">
      {items.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onDismiss={(id) => dispatch(toastDismissed(id))}
        />
      ))}
    </div>
  );
}

export default Toaster;
