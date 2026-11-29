import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

// Counts down the promotional free window on the active call, so the viewer can
// see billing coming rather than discovering it in their balance afterwards.
//
// The window is granted server-side (once per creator, ever) and announced over
// the "call:free_period" socket event; this only renders it. Once the window
// closes the badge steps aside and the existing "Spent / Earned" counter takes
// over — which is exactly the moment money starts moving.
function CallFreeBadge() {
  const freePeriod = useSelector((state) => state.calls.freePeriod);
  const isCreator = useSelector((state) => state.auth.user?.role === "creator");
  const [, tick] = useState(0);

  // Re-render once a second while the window is open. Cheap, and it keeps the
  // countdown honest without the server pushing a tick every second.
  useEffect(() => {
    if (!freePeriod || freePeriod.ended) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [freePeriod]);

  if (!freePeriod) return null;

  const msLeft = freePeriod.endsAt - Date.now();
  const secondsLeft = Math.max(0, Math.ceil(msLeft / 1000));

  if (freePeriod.ended || secondsLeft <= 0) {
    return (
      <span className="call-points spent" title="The free period is over — this call is now billed">
        {isCreator ? "Earning" : "Charging"} now
      </span>
    );
  }

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <span
      className="call-points"
      style={{ background: "rgba(34,197,94,0.9)", color: "#fff", fontWeight: 700 }}
      title={
        isCreator
          ? "Introductory free time with this viewer — billing starts after it"
          : "Your free time with this creator. You won't be charged until it runs out."
      }
    >
      Free · {mm}:{ss} left
    </span>
  );
}

export default CallFreeBadge;
