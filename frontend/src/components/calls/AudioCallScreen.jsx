import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import CallFreeBadge from "./CallFreeBadge";
import useAgoraAudioCall from "../../hooks/useAgoraAudioCall";
import { activeCallEnded, callsErrorSet } from "../../features/calls/callsSlice";
import { emitWithAck } from "../../services/socket";
import { callsApi } from "../../api/client";
import CallChatPanel from "./CallChatPanel";



const formatDuration = (totalSeconds) => {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

const networkLabel = (q) => {
  if (q < 0) return "—";
  if (q >= 80) return "Excellent";
  if (q >= 60) return "Good";
  if (q >= 40) return "Fair";
  if (q >= 20) return "Poor";
  return "Bad";
};

function AudioCallScreen() {
  const dispatch = useDispatch();
  const activeCall = useSelector((state) => state.calls.activeCall);
  const billedPoints = useSelector((state) => state.calls.callBilledPoints);
  const token = useSelector((state) => state.auth.token);
  const isCreator = useSelector((state) => state.auth.user?.role === "creator");

  const {
    joinCall,
    leaveCall,
    toggleMute,
    toggleSpeaker,
    connectionState,
    muted,
    speakerOn,
    remoteJoined,
    networkQuality,
    error,
  } = useAgoraAudioCall();

  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(null);

  useEffect(() => {
    if (!activeCall) return undefined;
    startedAtRef.current = Date.now();
    joinCall(activeCall.callId);
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - (startedAtRef.current || Date.now())) / 1000));
    }, 1000);
    return () => clearInterval(t);
    // joinCall is stable (useCallback). Re-run only when the call itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.callId]);

  // Browser-close safety: notify server so the peer gets a clean call:ended.
  useEffect(() => {
    if (!activeCall) return undefined;
    const onBeforeUnload = () => {
      const socket = window.__cp_socket;
      try {
        socket?.emit?.("call:ended", { callId: activeCall.callId });
      } catch {
        // ignore — best-effort
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [activeCall]);

  useEffect(() => {
    if (error) dispatch(callsErrorSet(error));
  }, [error, dispatch]);

  // Start the billing clock only when the peer's audio actually arrives.
  // While the call sits on "Connecting…", connectedAt stays unset → 0 charge.
  const connectedSentRef = useRef(false);
  useEffect(() => {
    if (remoteJoined && activeCall && !connectedSentRef.current) {
      connectedSentRef.current = true;
      // Reset the on-screen timer so it counts from the real connect moment,
      // matching the billed duration (not the "Connecting…" wait time).
      startedAtRef.current = Date.now();
      setElapsed(0);
      emitWithAck("call:connected", { callId: activeCall.callId }).catch(() => null);
    }
  }, [remoteJoined, activeCall]);

  const reconnecting = useMemo(
    () => connectionState === "RECONNECTING" || connectionState === "DISCONNECTING",
    [connectionState]
  );

  const handleHangup = async () => {
    if (!activeCall) return;
    try {
      await emitWithAck("call:ended", { callId: activeCall.callId });
    } catch {
      if (token) {
        await callsApi.updateStatus(token, activeCall.callId, "ENDED").catch(() => null);
      }
    }
    await leaveCall();
    dispatch(activeCallEnded());
  };

  if (!activeCall) return null;

  const peerInitial = (activeCall.peerName || "U").charAt(0).toUpperCase();

  return (
    <div className="active-call-overlay audio-call-overlay" role="dialog" aria-modal="true">
      <div className="audio-call-layout">
        <div className="audio-call-stage">
          <div className="audio-call-avatar" aria-hidden="true">
            <span className="audio-call-avatar-letter">{peerInitial}</span>
          </div>
          <h2 className="audio-call-peer">{activeCall.peerName || "Connected"}</h2>
          <p className="audio-call-state muted">
            {remoteJoined
              ? `On call · ${formatDuration(elapsed)}`
              : "Connecting…"}
          </p>

          {reconnecting && (
            <div className="call-banner warning">Reconnecting…</div>
          )}

          {error && (
            <div className="call-banner warning">{error}</div>
          )}

          <div className="audio-call-meta muted">
            Network: {networkLabel(networkQuality)}
          </div>

          {remoteJoined && <CallFreeBadge />}

          {remoteJoined && (
            <div className={`call-points ${isCreator ? "earned" : "spent"}`}>
              {isCreator ? "Earned" : "Spent"}: <strong>{billedPoints} pts</strong>
            </div>
          )}

          <div className="call-controls audio-call-controls">
            <button
              type="button"
              className={`btn ${muted ? "primary" : "ghost-btn"}`}
              onClick={toggleMute}
            >
              {muted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              className={`btn ${speakerOn ? "ghost-btn" : "primary"}`}
              onClick={toggleSpeaker}
            >
              {speakerOn ? "Speaker off" : "Speaker on"}
            </button>
            <button type="button" className="btn danger" onClick={handleHangup}>
              Hang up
            </button>
          </div>
        </div>

        {/* <CallChatPanel /> */}
      </div>
    </div>
  );
}

export default AudioCallScreen;
