import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { availabilityApi } from "../../api/client";

// Shows the creator's current presence state. Polls /availability/status
// every 15s AND listens for stream:started/ended socket broadcasts so the
// label flips to "LIVE" instantly when the creator goes live.

const LABELS = {
  online: { text: "Online", className: "badge-online" },
  in_call: { text: "In a call", className: "badge-incall" },
  streaming: { text: "● LIVE", className: "badge-live" },
  offline: { text: "Offline", className: "badge-offline" },
};

function CreatorStatusBadge({ userId }) {
  const { token } = useSelector((state) => state.auth);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!userId || !token) return undefined;
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const { data } = await availabilityApi.status(token, userId);
        if (!cancelled) setStatus(data.data?.status || (data.data?.isOnline ? "online" : "offline"));
      } catch {
        if (!cancelled) setStatus("offline");
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);

    // Live stream broadcasts let us update INSTANTLY rather than waiting
    // for the next poll cycle. Cheap because we listen on window events
    // dispatched by useSocket — no per-creator socket subscriptions.
    const onStarted = (e) => {
      if (e.detail?.hostUserId === userId) setStatus("streaming");
    };
    const onEnded = (e) => {
      if (e.detail?.hostUserId === userId) fetchStatus();
    };
    window.addEventListener("stream:started", onStarted);
    window.addEventListener("stream:ended", onEnded);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("stream:started", onStarted);
      window.removeEventListener("stream:ended", onEnded);
    };
  }, [userId, token]);

  if (!status) return <span className="status-badge badge-pending">…</span>;
  const meta = LABELS[status] || LABELS.offline;
  return <span className={`status-badge ${meta.className}`}>{meta.text}</span>;
}

export default CreatorStatusBadge;
