import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FiPhoneOff, FiVideo } from "react-icons/fi";
import { outgoingCallCleared, callsErrorSet } from "../../features/calls/callsSlice";
import { emitWithAck } from "../../services/socket";
import { callsApi } from "../../api/client";

// Web Audio API synthesized phone ringback tone for caller
const useRingbackTone = (active) => {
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
        // Standard telephone ringback tone: 440Hz + 480Hz for 1.8s then 3s pause
        [440, 480].forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = freq;
          osc.type = "sine";
          gain.gain.setValueAtTime(0, startAt);
          gain.gain.linearRampToValueAtTime(0.08, startAt + 0.05);
          gain.gain.linearRampToValueAtTime(0.08, startAt + 1.8);
          gain.gain.linearRampToValueAtTime(0, startAt + 1.85);
          osc.connect(gain).connect(ctx.destination);
          osc.start(startAt);
          osc.stop(startAt + 1.9);
        });
      };

      let next = ctx.currentTime + 0.1;
      const tick = () => {
        if (cancelled) return;
        playBurst(next);
        next += 4.5;
        const handle = setTimeout(tick, 4200);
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

function OutgoingCallModal() {
  const dispatch = useDispatch();
  const outgoingCall = useSelector((state) => state.calls.outgoingCall);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const token = useSelector((state) => state.auth.token);

  const visible = !!outgoingCall && !activeCall;
  useRingbackTone(visible);

  const handleCancel = async () => {
    if (!outgoingCall) return;
    try {
      await emitWithAck("call:cancelled", { callId: outgoingCall.callId });
    } catch {
      if (token) {
        await callsApi
          .updateStatus(token, outgoingCall.callId, "CANCELLED")
          .catch(() => null);
      }
    }
    dispatch(outgoingCallCleared());
  };

  if (!visible) return null;

  const calleeName = outgoingCall.calleeName || "Creator";
  const avatarUrl =
    outgoingCall.calleeAvatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      calleeName
    )}&background=7c3aed&color=fff&size=160`;

  return (
    <div
      className="fixed inset-0 z-[1060] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-sm bg-gradient-to-b from-slate-900 to-slate-950 border border-purple-500/30 rounded-3xl p-8 text-center shadow-2xl text-white space-y-6">
        {/* Pulsing Avatar Area */}
        <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-purple-600/25 animate-ping" />
          <div className="absolute -inset-2 rounded-full border border-purple-500/40 animate-pulse" />
          <div className="relative w-24 h-24 rounded-full overflow-hidden p-1 bg-slate-900 ring-2 ring-purple-500/50 shadow-xl">
            <img
              src={avatarUrl}
              alt={calleeName}
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        </div>

        {/* Identity & Status */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/25 text-purple-300 text-xs font-semibold">
            <FiVideo className="w-3.5 h-3.5 text-purple-400" />
            <span>Private Video Call</span>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">
            {calleeName}
          </h2>
          <p className="text-xs text-slate-400 animate-pulse">
            Ringing... Waiting for creator to answer
          </p>
        </div>

        {/* Action Button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleCancel}
            className="w-full py-3 px-5 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-red-600/30"
          >
            <FiPhoneOff className="w-4 h-4" />
            <span>Cancel Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default OutgoingCallModal;
