import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import useAgoraStream from "../../hooks/useAgoraStream";
import StreamChat from "./StreamChat";

// Viewer-side player. Pass the active livestream's callId; the hook joins
// as audience and renders the host's video into containerRef. Use this on
// the creator's profile page when status === "streaming".

const formatLiveTime = (totalSeconds) => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, "0");
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
};

function LiveStreamPlayer({ callId, creatorName, onLeave }) {
  const {
    joinStream,
    leaveStream,
    containerRef,
    viewerCount,
    connectionState,
    hostJoined,
    error,
    audioBlocked,
    resumeAudio,
    preview,
  } = useAgoraStream();

  const { user } = useSelector((state) => state.auth || {});
  const isCreator = user?.role?.toLowerCase() === "creator";

  useEffect(() => {
    if (!callId) return undefined;
    joinStream(callId);
    return () => {
      leaveStream();
    };
    // joinStream/leaveStream are stable; only re-join when callId changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  // Live elapsed timer (#13) — starts once the host's video actually arrives.
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(null);
  useEffect(() => {
    if (!hostJoined) return undefined;
    if (!startRef.current) startRef.current = Date.now();
    const t = setInterval(
      () => setElapsed(Math.floor((Date.now() - startRef.current) / 1000)),
      1000
    );
    return () => clearInterval(t);
  }, [hostJoined]);

  return (
    <div className="active-call-overlay livestream-viewer-overlay">
      <div className="active-call-stage">
        <div className="remote-video" ref={containerRef}>
          {!hostJoined && !preview?.ended && (
            <div className="remote-placeholder">
              <p>{connectionState === "CONNECTED" ? "Waiting for host…" : "Connecting…"}</p>
            </div>
          )}

          {/* Free preview has run out (or was already used). The server has
              already stopped the media — this is the conversion prompt. */}
          {preview?.ended && (
            <div className="remote-placeholder" style={{ textAlign: "center", padding: "2rem 1.5rem" }}>
              <div style={{ fontSize: "2rem", lineHeight: 1 }}>🔒</div>
              <p style={{ fontWeight: 700, fontSize: "1.15rem", margin: "0.75rem 0 0.25rem" }}>
                Your free preview has ended
              </p>
              {isCreator ? (
                <>
                  <p className="muted" style={{ margin: "0 0 1.25rem", maxWidth: 320 }}>
                    Creator accounts cannot purchase fan subscriptions. Switch to a fan account to subscribe to live streams.
                  </p>
                  {onLeave && (
                    <button type="button" onClick={onLeave} className="btn primary">
                      Leave Stream
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="muted" style={{ margin: "0 0 1.25rem", maxWidth: 320 }}>
                    Subscribe to keep watching this stream and unlock all premium content across the
                    platform.
                  </p>
                  <Link to="/fan/subscription" className="btn primary">
                    Subscribe to continue watching
                  </Link>
                </>
              )}
            </div>
          )}
        </div>

        <div className="call-meta">
          <span className="live-pill">● LIVE</span>
          {/* Countdown during the free window, so the paywall is never a
              surprise — the viewer can see it coming and act before it lands. */}
          {preview?.active && (
            <span
              className="call-timer"
              style={{ background: "rgba(255,75,43,0.9)", color: "#fff", fontWeight: 700 }}
            >
              Free preview · {preview.secondsLeft}s
            </span>
          )}
          {hostJoined && <span className="call-timer">⏱ {formatLiveTime(elapsed)}</span>}
          <span className="call-timer">{viewerCount} watching</span>
          <span className="call-peer">{creatorName || "Live Stream"}</span>
        </div>

        {audioBlocked && hostJoined && (
          <button
            type="button"
            className="btn primary tap-to-unmute"
            onClick={resumeAudio}
          >
            🔊 Tap to enable sound
          </button>
        )}

        <StreamChat callId={callId} canGift />

        <div className="call-controls">
          <button type="button" className="btn danger" onClick={onLeave}>
            x
          </button>
        </div>
      </div>
      {error && <p className="error-text overlay-error">{error}</p>}
    </div>
  );
}

export default LiveStreamPlayer;
