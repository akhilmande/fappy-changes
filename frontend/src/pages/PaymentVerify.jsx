import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { verifyTopUpPayment } from "../features/wallet/walletSlice";
import { fetchSubscription } from "../features/subscription/subscriptionSlice";

// Landing page the Jetpe gateway redirects back to after payment. It reads the
// order id (from the gateway's query params, falling back to the one we stashed
// in sessionStorage before redirecting) and confirms it with our backend, which
// re-checks the gateway and credits the wallet. Because the gateway can lag a
// moment behind the redirect, a PENDING result is polled a few times.
const MAX_POLLS = 5;
const POLL_DELAY_MS = 2500;

function PaymentVerify() {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);

  const [state, setState] = useState("verifying"); // verifying | success | failed | pending | error
  const [detail, setDetail] = useState(null);
  const startedRef = useRef(false);

  const orderId =
    searchParams.get("order_id") ||
    searchParams.get("orderId") ||
    sessionStorage.getItem("pending_topup_order");

  useEffect(() => {
    // React 18 StrictMode mounts effects twice in dev — guard so we don't fire
    // two verify chains for the same order.
    if (startedRef.current) return undefined;
    startedRef.current = true;

    if (!orderId) {
      setState("error");
      setDetail("No order reference found.");
      return undefined;
    }

    let cancelled = false;
    let timer;

    const poll = async (attempt) => {
      try {
        const res = await dispatch(verifyTopUpPayment(orderId)).unwrap();
        if (cancelled) return;

        if (res.status === "SUCCESS") {
          sessionStorage.removeItem("pending_topup_order");
          // A subscription order activates access rather than crediting points —
          // refresh the subscription state so the app unlocks immediately.
          if (res.purpose === "SUBSCRIPTION") dispatch(fetchSubscription());
          setDetail(res);
          setState("success");
        } else if (res.status === "FAILED") {
          sessionStorage.removeItem("pending_topup_order");
          setDetail(res);
          setState("failed");
        } else if (attempt < MAX_POLLS) {
          setState("pending");
          timer = setTimeout(() => poll(attempt + 1), POLL_DELAY_MS);
        } else {
          setState("pending"); // still pending after retries — let the user re-check
        }
      } catch (err) {
        if (cancelled) return;
        setState("error");
        setDetail(typeof err === "string" ? err : "Verification failed");
      }
    };

    poll(1);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [dispatch, orderId]);

  const isSubscription = detail?.purpose === "SUBSCRIPTION";
  const isCreator = user?.role?.toLowerCase() === "creator";
  const walletHref = isCreator ? "/creator/wallet" : "/fan";
  const backHref = isSubscription ? (isCreator ? "/" : "/fan/subscription") : walletHref;
  const backLabel = isSubscription ? (isCreator ? "Return to feed" : "Back to subscription") : "Back to wallet";
  const subscriptionEnds = detail?.currentPeriodEnd
    ? new Date(detail.currentPeriodEnd).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <main className="page-wrap" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
      <div className="card" style={{ maxWidth: 460, textAlign: "center", padding: "2rem" }}>
        {state === "verifying" && (
          <>
            <h2>Confirming your payment…</h2>
            <p>Please wait while we verify your top-up with the payment gateway.</p>
          </>
        )}

        {state === "pending" && (
          <>
            <h2>Payment is processing</h2>
            <p>
              The gateway hasn’t confirmed yet. This can take a moment — you can refresh this
              page, or check your wallet shortly.
            </p>
          </>
        )}

        {state === "success" && (
          <>
            <h2>✅ Payment successful</h2>
            {isSubscription ? (
              <p>
                Your premium subscription is active.
                {subscriptionEnds ? ` Access runs through ${subscriptionEnds}.` : ""}
              </p>
            ) : (
              <p>
                {detail?.points ? `${detail.points} points added.` : "Your wallet has been topped up."}
                {typeof detail?.balance === "number" ? ` New balance: ${detail.balance} pts.` : ""}
              </p>
            )}
          </>
        )}

        {state === "failed" && (
          <>
            <h2>❌ Payment failed</h2>
            <p>{detail?.message || "Your payment did not go through. No points were added."}</p>
          </>
        )}

        {state === "error" && (
          <>
            <h2>Couldn’t verify payment</h2>
            <p>{detail || "Something went wrong while confirming your payment."}</p>
          </>
        )}

        <div style={{ marginTop: "1.5rem" }}>
          <Link to={backHref} className="btn btn-primary">
            {backLabel}
          </Link>
        </div>
      </div>
    </main>
  );
}

export default PaymentVerify;
