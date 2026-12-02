import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FiPhone, FiPhoneOff, FiVideo, FiMic } from "react-icons/fi";
import {
  incomingCallCleared,
  activeCallStarted,
  callsErrorSet,
} from "../../features/calls/callsSlice";
import { emitWithAck } from "../../services/socket";
import callErrorMessage from "../../features/calls/callErrorMessage";

const RING_TIMEOUT_SECONDS = 30;

// Synthesized Web Audio ringtone for incoming calls
const useRingtone = (active) => {
  const ctxRef = useRef(null);
  const stopRef = useRef(null);

  useEffect(() => {
    if (!active) {
      stopRef.current?.();
      return undefined;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return undefined;

      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      let cancelled = false;

      const playBurst = (startAt) => {
        // Melodic ringtone: 523Hz (C5) -> 659Hz (E5) -> 784Hz (G5)
        [0, 0.25, 0.5].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = [523, 659, 784][idx];
          osc.type = "sine";
          gain.gain.setValueAtTime(0, startAt + offset);
          gain.gain.linearRampToValueAtTime(0.12, startAt + offset + 0.05);
          gain.gain.linearRampToValueAtTime(0, startAt + offset + 0.22);
          osc.connect(gain).connect(ctx.destination);
          osc.start(startAt + offset);
          osc.stop(startAt + offset + 0.24);
        });
      };

      let next = ctx.currentTime + 0.05;
      const tick = () => {
        if (cancelled) return;
        playBurst(next);
        next += 2.8;
        const handle = setTimeout(tick, 2600);
        stopRef.current = () => {
          cancelled = true;
          clearTimeout(handle);
          try {
            ctx.close();
          } catch {
            /* ignore */
          }
        };
      };
      tick();

      return () => stopRef.current?.();
    } catch {
      return undefined;
    }
  }, [active]);
};

function IncomingCallModal() {
  const dispatch = useDispatch();
  const incoming = useSelector((state) => state.calls.incomingCall);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const [secondsLeft, setSecondsLeft] = useState(RING_TIMEOUT_SECONDS);

  // Reset countdown on new call
  useEffect(() => {
    if (!incoming) return undefined;
    setSecondsLeft(RING_TIMEOUT_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [incoming?.callId]);

  // Fire auto-reject when timer expires
  useEffect(() => {
    if (!incoming || secondsLeft > 0) return;
    handleReject(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, incoming]);

  const handleAccept = async () => {
    if (!incoming) return;
    try {
      await emitWithAck("call:accepted", { callId: incoming.callId });
      dispatch(
        activeCallStarted({
          callId: incoming.callId,
          channelName: incoming.channelName,
          callType: incoming.callType,
          role: "publisher",
          peerUserId: incoming.callerId,
          peerName: incoming.callerName,
        })
      );
    } catch (err) {
      dispatch(callsErrorSet(callErrorMessage(err, "Could not accept call")));
      dispatch(incomingCallCleared());
    }
  };

  const handleReject = async (auto = false) => {
    if (!incoming) return;
    try {
      await emitWithAck("call:rejected", { callId: incoming.callId });
    } catch {
      // best-effort
    }
    if (auto) {
      dispatch(callsErrorSet("Missed call"));
    }
    dispatch(incomingCallCleared());
  };

  const visible = useMemo(() => !!incoming && !activeCall, [incoming, activeCall]);
  useRingtone(visible);

  if (!visible) return null;

  const isVideo = incoming.callType !== "AUDIO_CALL";
  const callerName = incoming.callerName || "A Viewer";
  const avatarUrl =
    incoming.callerAvatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      callerName
    )}&background=7c3aed&color=fff&size=160`;

  return (
    <div
      className="fixed inset-0 z-[1060] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-sm bg-gradient-to-b from-slate-900 to-slate-950 border border-purple-500/35 rounded-3xl p-7 text-center shadow-2xl text-white space-y-6">
        {/* Animated Radar Pulse Avatar */}
        <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-purple-600/30 animate-ping" />
          <div className="absolute -inset-2 rounded-full border border-purple-500/40 animate-pulse" />
          <div className="relative w-24 h-24 rounded-full overflow-hidden p-1 bg-slate-900 ring-2 ring-purple-500/60 shadow-xl">
            <img
              src={avatarUrl}
              alt={callerName}
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        </div>

        {/* Identity & Call Type Badge */}
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-semibold">
            {isVideo ? <FiVideo className="w-3.5 h-3.5" /> : <FiMic className="w-3.5 h-3.5" />}
            <span>Incoming {isVideo ? "Private Video Call" : "Audio Call"}</span>
          </div>

          <h2 className="text-xl font-extrabold tracking-tight text-white">
            {callerName}
          </h2>

          <p className="text-xs text-slate-400">
            Auto-declines in <span className="font-bold text-purple-400">{secondsLeft}s</span>
          </p>
        </div>

        {/* Action Buttons: Decline (Red) and Accept (Green) */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={() => handleReject(false)}
            className="py-3 px-4 rounded-2xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-400 hover:text-red-300 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
          >
            <FiPhoneOff className="w-4 h-4" />
            <span>Decline</span>
          </button>

          <button
            type="button"
            onClick={handleAccept}
            className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-600/30 active:scale-95 animate-pulse"
          >
            <FiPhone className="w-4 h-4" />
            <span>Accept Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default IncomingCallModal;
