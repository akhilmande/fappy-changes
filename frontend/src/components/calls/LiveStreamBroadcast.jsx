import { useEffect, useRef, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { callsApi, availabilityApi } from "../../api/client";
import { emitWithAck, getSocket } from "../../services/socket";
import useAgoraStream from "../../hooks/useAgoraStream";
import StreamChat from "./StreamChat";
import {
  FiRadio,
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiUsers,
  FiClock,
  FiActivity,
  FiWifi,
  FiAlertCircle,
  FiCheckCircle,
  FiCopy,
  FiCheck,
  FiShare2,
  FiSettings,
  FiPower,
  FiPlay,
  FiSquare,
  FiChevronDown,
  FiChevronUp,
  FiX,
  FiShield,
  FiInfo,
  FiExternalLink,
  FiMaximize2,
  FiMinimize2,
  FiRefreshCw,
} from "react-icons/fi";
import { IoCameraReverseOutline } from "react-icons/io5";

const formatLiveTime = (totalSeconds) => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
};

const copyToClipboard = async (text) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(el);
  return ok;
};

function LiveStreamBroadcast() {
  const { user, token } = useSelector((state) => state.auth);
  const [callId, setCallId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const {
    startStream,
    endStream,
    toggleAudio,
    toggleVideo,
    flipCamera,
    cameraFacing,
    switchingCamera,
    isMuted,
    isCameraOff,
    containerRef,
    viewerCount,
    connectionState,
    error: streamError,
  } = useAgoraStream();

  // Live elapsed timer. Counts from the moment the stream starts.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!callId) {
      setElapsed(0);
      return undefined;
    }
    const start = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, [callId]);

  // Keep latest callId/token in refs for unmount cleanup
  const callIdRef = useRef(null);
  const tokenRef = useRef(token);
  useEffect(() => {
    callIdRef.current = callId;
  }, [callId]);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // If creator leaves while live, clean up so they don't remain "live"
  useEffect(() => {
    return () => {
      const id = callIdRef.current;
      if (!id) return;
      try {
        getSocket()?.emit("stream:ended", { callId: id });
      } catch {
        // best-effort on unmount
      }
      availabilityApi.setStatus(tokenRef.current, "online").catch(() => null);
    };
  }, []);

  const handleStart = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await callsApi.initiate(token, { callType: "LIVESTREAM" });
      const id = data.data.id;
      setCallId(id);
      const started = await startStream(id);
      if (!started) {
        await emitWithAck("stream:ended", { callId: id }).catch(() => null);
        setCallId(null);
        return;
      }
      await emitWithAck("stream:started", { callId: id });
      await availabilityApi.setStatus(token, "streaming").catch(() => null);
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setIsFullscreen(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Failed to start stream");
    } finally {
      setBusy(false);
    }
  };

  const handleEnd = async () => {
    if (!callId) return;
    setBusy(true);
    setShowEndModal(false);
    try {
      await emitWithAck("stream:ended", { callId }).catch(() => null);
      await endStream();
      await availabilityApi.setStatus(token, "online").catch(() => null);
      setIsFullscreen(false);
      setCallId(null);
    } catch (err) {
      setError(err.message || "Failed to end stream");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    const publicProfileUrl = `${window.location.origin}/creators/${user?.id || ""}`;
    const success = await copyToClipboard(publicProfileUrl);
    if (success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    }
  };

  const live = !!callId;

  // Stream state status badge computation
  const streamStatus = useMemo(() => {
    if (busy && !live) return "connecting";
    if (busy && live) return "ending";
    if (live) return "live";
    return "offline";
  }, [busy, live]);

  const activeError = error || streamError;

  return (
    <div className="w-full max-w-[1350px] mx-auto py-3 px-3 sm:py-6 sm:px-6 space-y-4 sm:space-y-6">
      {/* 1. Live Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 pb-3 sm:pb-4 border-b border-[var(--border-main)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] sm:text-xs font-semibold tracking-wider uppercase text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full">
              Live Broadcast Studio
            </span>
          </div>
          <h1 className="text-xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Live Studio
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-0.5 sm:mt-1 max-w-xl leading-relaxed">
            Go live, connect with your audience, and manage your stream from one place.
          </p>
        </div>

        {/* Clear stream status badge */}
        <div className="self-start sm:self-center shrink-0">
          {streamStatus === "offline" && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              Offline
            </span>
          )}
          {streamStatus === "connecting" && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shadow-2xs animate-pulse">
              <div className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              Connecting
            </span>
          )}
          {streamStatus === "live" && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Live
            </span>
          )}
          {streamStatus === "ending" && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shadow-2xs">
              <div className="w-2 h-2 rounded-full bg-purple-500 animate-spin" />
              Ending
            </span>
          )}
        </div>
      </div>

      {/* Error alert banner */}
      {activeError && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 animate-fade-in">
          <FiAlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <p className="font-semibold">Stream Issue Detected</p>
            <p className="text-xs sm:text-sm mt-0.5 opacity-90">{activeError}</p>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-600 dark:text-rose-400 hover:opacity-80 p-1 cursor-pointer"
            aria-label="Dismiss error"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Main Live Workspace (Two-column layout on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT / MAIN (8 Columns): Video Stage + Live Information */}
        <div className="lg:col-span-8 space-y-6">
          {/* Main Video Stage Container */}
          <div
            className={`livestream-stage-wrap ${
              isFullscreen
                ? "livestream-broadcast-fullscreen fixed inset-0 z-[1060] h-[100dvh] w-full bg-black flex items-center justify-center overflow-hidden"
                : "livestream-broadcast-compact relative w-full aspect-video rounded-2xl sm:rounded-3xl overflow-hidden bg-[#0a0c13] border border-[var(--border-main)] shadow-lg flex items-center justify-center"
            }`}
          >
            {/* Agora Video Render Surface — stays mounted so WebRTC can attach */}
            <div
              ref={containerRef}
              className="absolute inset-0 w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
            />

            {/* Offline Preview State: Polished graphical preview instead of empty black screen */}
            {!live && streamStatus !== "connecting" && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#131724]/95 to-[#0b0e17]/95">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-purple-500/10 border border-purple-500/25 text-purple-400 flex items-center justify-center mb-4 shadow-inner">
                  <FiRadio className="w-8 h-8 sm:w-10 sm:h-10" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                  You’re currently offline
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-md leading-relaxed">
                  Start your live stream when you’re ready. Your camera and microphone will activate, and viewers will be notified instantly.
                </p>

                {/* Readiness Chips */}
                <div className="flex items-center gap-2 sm:gap-3 mt-5 flex-wrap justify-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-slate-300">
                    <FiShield className="w-3.5 h-3.5 text-emerald-400" />
                    HTTPS Secure
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-slate-300">
                    <FiVideo className="w-3.5 h-3.5 text-purple-400" />
                    720p HD Camera
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-slate-300">
                    <FiMic className="w-3.5 h-3.5 text-indigo-400" />
                    Studio Audio
                  </span>
                </div>
              </div>
            )}

            {/* Connecting State Overlay */}
            {streamStatus === "connecting" && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-[#090c14]/90 backdrop-blur-xs">
                <div className="w-14 h-14 rounded-2xl border-3 border-purple-500/30 border-t-purple-500 rounded-full animate-spin mb-4" />
                <h4 className="text-base font-bold text-white">
                  Connecting broadcast...
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Initializing camera, audio tracks, and streaming channel
                </p>
              </div>
            )}

            {/* Live Camera Paused Overlay */}
            {live && isCameraOff && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-[#090c14]/85 backdrop-blur-xs">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mb-3 border border-amber-500/20">
                  <FiVideoOff className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-white">
                  Camera is temporarily turned off
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Audio is still broadcasting to your viewers
                </p>
              </div>
            )}

            {/* Live Video HUD Overlays */}
            {live && (
              <>
                {/* Top Overlay HUD Bar */}
                <div
                  className={`absolute z-20 flex items-center justify-between gap-1 pointer-events-none ${
                    isFullscreen
                      ? "top-1.5 left-2 right-2 pt-[env(safe-area-inset-top)]"
                      : "top-1 left-1.5 right-1.5 sm:top-2.5 sm:left-3 sm:right-3"
                  }`}
                >
                  {/* Left Badges: LIVE, Duration, Viewers */}
                  <div className="flex items-center gap-1 sm:gap-2 min-w-0 pointer-events-auto">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[9.5px] sm:text-xs font-extrabold bg-rose-600 text-white shadow-md shadow-rose-600/30 whitespace-nowrap shrink-0">
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>

                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9.5px] sm:text-xs font-bold bg-black/60 backdrop-blur-md text-white border border-white/10 shadow-xs whitespace-nowrap shrink-0">
                      <FiClock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-purple-400" />
                      {formatLiveTime(elapsed)}
                    </span>

                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9.5px] sm:text-xs font-bold bg-black/60 backdrop-blur-md text-white border border-white/10 shadow-xs whitespace-nowrap shrink-0">
                      <FiUsers className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-sky-400" />
                      <span>{viewerCount}</span>
                      <span className="hidden sm:inline">
                        {viewerCount === 1 ? "viewer" : "viewers"}
                      </span>
                    </span>
                  </div>

                  {/* Right Badges: Mic State, Connection, Fullscreen Toggle */}
                  <div className="flex items-center gap-1 sm:gap-2 shrink-0 pointer-events-auto">
                    {isMuted && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9.5px] sm:text-xs font-semibold bg-rose-600/90 text-white shadow-xs whitespace-nowrap">
                        <FiMicOff className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span className="hidden sm:inline">Muted</span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9.5px] sm:text-xs font-medium bg-black/55 backdrop-blur-md text-slate-200 border border-white/10 whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span className="hidden sm:inline">{connectionState}</span>
                      <span className="sm:hidden">
                        {connectionState === "CONNECTED" ? "OK" : connectionState}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setIsFullscreen((prev) => !prev)}
                      className="p-1 sm:p-2 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/15 backdrop-blur-md transition cursor-pointer shadow-xs"
                      title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                      aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                    >
                      {isFullscreen ? (
                        <FiMinimize2 className="w-3 h-3 sm:w-4 sm:h-4" />
                      ) : (
                        <FiMaximize2 className="w-3 h-3 sm:w-4 sm:h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Real-time Stream Chat Overlay */}
                <StreamChat callId={callId} />

                {/* Fullscreen Bottom Floating Controls */}
                {isFullscreen && (
                  <div className="absolute bottom-3 left-0 right-0 z-[1030] px-3 pb-[env(safe-area-inset-bottom)] flex items-center justify-center pointer-events-none">
                    <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-black/65 backdrop-blur-xl border border-white/15 shadow-2xl">
                      <button
                        type="button"
                        onClick={toggleAudio}
                        className={`p-2.5 rounded-xl text-white transition cursor-pointer ${
                          isMuted ? "bg-rose-600 hover:bg-rose-700" : "bg-white/15 hover:bg-white/25"
                        }`}
                        title={isMuted ? "Unmute Mic" : "Mute Mic"}
                        aria-label={isMuted ? "Unmute Mic" : "Mute Mic"}
                      >
                        {isMuted ? <FiMicOff className="w-4 h-4" /> : <FiMic className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={toggleVideo}
                        className={`p-2.5 rounded-xl text-white transition cursor-pointer ${
                          isCameraOff ? "bg-rose-600 hover:bg-rose-700" : "bg-white/15 hover:bg-white/25"
                        }`}
                        title={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
                        aria-label={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
                      >
                        {isCameraOff ? (
                          <FiVideoOff className="w-4 h-4" />
                        ) : (
                          <FiVideo className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={flipCamera}
                        disabled={isCameraOff || switchingCamera}
                        className={`p-2.5 rounded-xl text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          cameraFacing === "environment"
                            ? "bg-purple-600 hover:bg-purple-500"
                            : "bg-white/15 hover:bg-white/25"
                        }`}
                        title={
                          cameraFacing === "environment"
                            ? "Switch to Front Camera"
                            : "Switch to Back Camera"
                        }
                        aria-label="Switch front or back camera"
                      >
                        {switchingCamera ? (
                          <FiRefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <IoCameraReverseOutline className="w-4 h-4 text-cyan-300" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsFullscreen(false)}
                        className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                        title="Exit Fullscreen"
                        aria-label="Exit Fullscreen"
                      >
                        <FiMinimize2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowEndModal(true)}
                        disabled={busy}
                        className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                        title="End Live Stream"
                      >
                        <FiSquare className="w-3.5 h-3.5 fill-white" />
                        <span>End</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mobile Quick Stream Controls (immediately under video so no scrolling needed) */}
          <div className="lg:hidden">
            {!live ? (
              <button
                type="button"
                onClick={handleStart}
                disabled={busy}
                className="w-full py-3 px-4 rounded-2xl font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/25 active:scale-98 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Starting Stream...</span>
                  </>
                ) : (
                  <>
                    <FiPlay className="w-4 h-4 fill-white" />
                    <span>Go Live Now</span>
                  </>
                )}
              </button>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={toggleAudio}
                  className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl text-[11px] font-bold border transition cursor-pointer ${
                    isMuted
                      ? "bg-rose-500/15 text-rose-500 border-rose-500/35"
                      : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)]"
                  }`}
                >
                  {isMuted ? <FiMicOff className="w-3.5 h-3.5" /> : <FiMic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? "Unmute" : "Mic"}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleVideo}
                  className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl text-[11px] font-bold border transition cursor-pointer ${
                    isCameraOff
                      ? "bg-rose-500/15 text-rose-500 border-rose-500/35"
                      : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)]"
                  }`}
                >
                  {isCameraOff ? <FiVideoOff className="w-3.5 h-3.5" /> : <FiVideo className="w-3.5 h-3.5" />}
                  <span>{isCameraOff ? "Off" : "Cam"}</span>
                </button>

                <button
                  type="button"
                  onClick={flipCamera}
                  disabled={isCameraOff || switchingCamera}
                  className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl text-[11px] font-bold border transition cursor-pointer disabled:opacity-40 ${
                    cameraFacing === "environment"
                      ? "bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/40"
                      : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)]"
                  }`}
                  title={cameraFacing === "environment" ? "Switch to Front Camera" : "Switch to Back Camera"}
                >
                  {switchingCamera ? (
                    <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <IoCameraReverseOutline className="w-4 h-4 text-cyan-500" />
                  )}
                  <span>Flip</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  className="flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl text-[11px] font-bold bg-[var(--surface-main)] text-[var(--text-primary)] border border-[var(--border-main)] transition cursor-pointer"
                >
                  <FiMaximize2 className="w-3.5 h-3.5 text-purple-500" />
                  <span>Full</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowEndModal(true)}
                  disabled={busy}
                  className="flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl text-[11px] font-bold bg-rose-600 text-white shadow-sm transition cursor-pointer disabled:opacity-60"
                >
                  <FiSquare className="w-3 h-3 fill-white" />
                  <span>End</span>
                </button>
              </div>
            )}
          </div>

          {/* 3. Live Information Cards Row (Below Main Video) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-[var(--muted-text)] mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider">Status</span>
                <FiActivity className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-lg font-bold text-[var(--text-primary)] capitalize">
                {streamStatus}
              </div>
              <span className="text-xs text-[var(--muted-text)] mt-0.5 block">
                {live ? "Broadcasting live" : "Studio ready"}
              </span>
            </div>

            <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-[var(--muted-text)] mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider">Live Viewers</span>
                <FiUsers className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-lg font-bold text-[var(--text-primary)]">
                {live ? viewerCount : 0}
              </div>
              <span className="text-xs text-[var(--muted-text)] mt-0.5 block">
                {live ? "Audience in room" : "No active session"}
              </span>
            </div>

            <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-[var(--muted-text)] mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider">Duration</span>
                <FiClock className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-lg font-bold text-[var(--text-primary)]">
                {live ? formatLiveTime(elapsed) : "00:00"}
              </div>
              <span className="text-xs text-[var(--muted-text)] mt-0.5 block">
                {live ? "Session elapsed" : "Awaiting start"}
              </span>
            </div>

            <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-[var(--muted-text)] mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider">Connection</span>
                <FiWifi className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-lg font-bold text-[var(--text-primary)] truncate">
                {live ? connectionState : "Standby"}
              </div>
              <span className="text-xs text-[var(--muted-text)] mt-0.5 block">
                Low-latency WebRTC
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT / CONTROL PANEL (4 Columns): Stream Management & Controls */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
          {/* Main Controls Card */}
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)] tracking-tight">
                Stream Controls
              </h2>
              <p className="text-xs text-[var(--muted-text)] mt-0.5">
                {live ? "Manage your active live broadcast" : "Ready to start broadcasting?"}
              </p>
            </div>

            {/* Primary Action Button */}
            {!live ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <FiRadio className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    Ready to go live?
                  </div>
                  <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                    Clicking "Go Live" will activate your camera, start your public stream, and allow followers to join.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleStart}
                  disabled={busy}
                  className="w-full py-3.5 px-6 rounded-2xl font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/25 active:scale-98 transition-all flex items-center justify-center gap-2.5 text-base cursor-pointer disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Starting Stream...</span>
                    </>
                  ) : (
                    <>
                      <FiPlay className="w-5 h-5 fill-white" />
                      <span>Go Live Now</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-600 dark:text-rose-400">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    Broadcast is currently LIVE
                  </div>
                  <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                    Your stream is broadcasting to {viewerCount} viewer{viewerCount === 1 ? "" : "s"}. End when you finish your session.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowEndModal(true)}
                  disabled={busy}
                  className="w-full py-3.5 px-6 rounded-2xl font-bold text-white bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 shadow-md shadow-rose-600/25 active:scale-98 transition-all flex items-center justify-center gap-2.5 text-base cursor-pointer disabled:opacity-60"
                >
                  <FiSquare className="w-4 h-4 fill-white" />
                  <span>End Live Stream</span>
                </button>
              </div>
            )}

            {/* Device Toggles (Mic & Camera) */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-main)]">
              <span className="text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider block mb-2">
                Device Controls
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {/* Audio / Mic Toggle */}
                <button
                  type="button"
                  onClick={toggleAudio}
                  disabled={!live}
                  className={`flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-bold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isMuted
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                      : "bg-[var(--surface-soft)] text-[var(--text-primary)] border-[var(--border-main)] hover:bg-[var(--surface-pill)]"
                  }`}
                  title={isMuted ? "Unmute Microphone" : "Mute Microphone"}
                >
                  {isMuted ? <FiMicOff className="w-4 h-4" /> : <FiMic className="w-4 h-4" />}
                  <span>{isMuted ? "Unmute Mic" : "Mute Mic"}</span>
                </button>

                {/* Video / Camera Toggle */}
                <button
                  type="button"
                  onClick={toggleVideo}
                  disabled={!live}
                  className={`flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-bold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isCameraOff
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                      : "bg-[var(--surface-soft)] text-[var(--text-primary)] border-[var(--border-main)] hover:bg-[var(--surface-pill)]"
                  }`}
                  title={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
                >
                  {isCameraOff ? <FiVideoOff className="w-4 h-4" /> : <FiVideo className="w-4 h-4" />}
                  <span>{isCameraOff ? "Turn Cam On" : "Turn Cam Off"}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={flipCamera}
                disabled={!live || isCameraOff || switchingCamera}
                className={`w-full flex items-center justify-center gap-2 p-2.5 rounded-2xl text-xs font-bold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  cameraFacing === "environment"
                    ? "bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/40"
                    : "bg-[var(--surface-soft)] text-[var(--text-primary)] border-[var(--border-main)] hover:bg-[var(--surface-pill)]"
                }`}
                title={cameraFacing === "environment" ? "Switch to Front Camera" : "Switch to Back Camera"}
              >
                {switchingCamera ? (
                  <FiRefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <IoCameraReverseOutline className="w-4 h-4 text-cyan-500" />
                )}
                <span>
                  {cameraFacing === "environment" ? "Switch to Front Camera" : "Switch to Back Camera"}
                </span>
              </button>
              {!live && (
                <span className="text-2xs text-[var(--muted-text)] block text-center pt-0.5">
                  Device controls activate once stream begins
                </span>
              )}
            </div>

            {/* Quick Share Link */}
            <div className="pt-2 border-t border-[var(--border-main)] space-y-2">
              <span className="text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider block">
                Share Stream
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-xs text-[var(--text-primary)] font-semibold hover:border-purple-500/40 transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FiShare2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  {copiedLink ? "Link copied to clipboard!" : "Copy Public Stream Link"}
                </span>
                {copiedLink ? (
                  <FiCheck className="w-4 h-4 text-emerald-500" />
                ) : (
                  <FiCopy className="w-4 h-4 text-[var(--muted-text)]" />
                )}
              </button>
            </div>

            {/* Stream Settings Accordion */}
            <div className="pt-2 border-t border-[var(--border-main)]">
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider hover:text-[var(--text-primary)] transition py-1 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <FiSettings className="w-3.5 h-3.5" />
                  Stream Configuration
                </span>
                {showSettings ? (
                  <FiChevronUp className="w-4 h-4" />
                ) : (
                  <FiChevronDown className="w-4 h-4" />
                )}
              </button>

              {showSettings && (
                <div className="mt-3 p-3.5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-2.5 text-xs text-[var(--muted-text)] animate-fade-in">
                  <div className="flex justify-between items-center">
                    <span>Host Profile:</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {user?.name || "Creator"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Audience Access:</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Public (All Followers)
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Resolution:</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      720p HD (720p_1)
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Audio Profile:</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      Studio Music Standard
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. End Stream Confirmation Modal */}
      {showEndModal && (
        <div
          className="fixed inset-0 z-[1070] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setShowEndModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20">
              <FiPower className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                End Live Stream?
              </h3>
              <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1.5 leading-relaxed">
                Are you sure you want to conclude your broadcast? Your stream will stop immediately and all current viewers ({viewerCount}) will be disconnected.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEndModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
              >
                Keep Streaming
              </button>
              <button
                type="button"
                onClick={handleEnd}
                disabled={busy}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                {busy ? "Ending..." : "End Stream Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LiveStreamBroadcast;
