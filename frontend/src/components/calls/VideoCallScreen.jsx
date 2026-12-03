import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiMic,
  FiMicOff,
  FiVideo,
  FiVideoOff,
  FiVolume2,
  FiVolumeX,
  FiPhoneOff,
  FiMessageSquare,
  FiAlertTriangle,
  FiRadio,
  FiMaximize2,
  FiMinimize2,
  FiPlus,
  FiRefreshCw,
} from "react-icons/fi";
import { IoCameraReverseOutline } from "react-icons/io5";
import CallFreeBadge from "./CallFreeBadge";
import useAgoraCall from "../../hooks/useAgoraCall";
import { useDraggablePip } from "../../hooks/useDraggablePip";
import {
  activeCallEnded,
  callsErrorSet,
  callSummarySet,
} from "../../features/calls/callsSlice";
import { emitWithAck } from "../../services/socket";
import { callsApi } from "../../api/client";
import CallChatPanel from "./CallChatPanel";

const formatDuration = (totalSeconds) => {
  const m = Math.floor((totalSeconds || 0) / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor((totalSeconds || 0) % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
};

function VideoCallScreen() {
  const dispatch = useDispatch();
  const activeCall = useSelector((state) => state.calls.activeCall);
  const billedPoints = useSelector((state) => state.calls.callBilledPoints);
  const chatMessages = useSelector((state) => state.calls.chat.messages);
  const user = useSelector((state) => state.auth.user);
  const token = useSelector((state) => state.auth.token);
  const wallet = useSelector((state) => state.wallet);

  const isCreator = user?.role === "creator";
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(null);
  const [showChat, setShowChat] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pipSwapped, setPipSwapped] = useState(false);
  const { stageRef, pipRef, position: pipPos, isDragging, pipHandlers } = useDraggablePip({
    onTap: () => setPipSwapped((prev) => !prev),
  });

  const unreadChatCount = useMemo(() => {
    if (showChat) return 0;
    return chatMessages.filter(
      (m) => !m.readAt && m.senderId !== "self" && m.senderId !== user?.id
    ).length;
  }, [chatMessages, showChat, user?.id]);

  const {
    joinCall,
    leaveCall,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    flipCamera,
    speakerMuted,
    cameraFacing,
    switchingCamera,
    localContainerRef,
    remoteContainerRef,
    connectionState,
    muted,
    cameraOff,
    audioOnly,
    remoteJoined,
    error,
  } = useAgoraCall();

  // Auto join Agora channel on mount
  useEffect(() => {
    if (!activeCall) return undefined;
    startedAtRef.current = Date.now();
    joinCall(activeCall.callId, {
      cameraId: activeCall.cameraId,
      microphoneId: activeCall.microphoneId,
    });

    const timer = setInterval(() => {
      setElapsed(
        Math.floor((Date.now() - (startedAtRef.current || Date.now())) / 1000)
      );
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.callId]);

  // When remote media arrives, notify backend so pro-rated billing starts
  const connectedSentRef = useRef(false);
  useEffect(() => {
    if (remoteJoined && activeCall && !connectedSentRef.current) {
      connectedSentRef.current = true;
      startedAtRef.current = Date.now();
      setElapsed(0);
      emitWithAck("call:connected", { callId: activeCall.callId }).catch(() => null);
    }
  }, [remoteJoined, activeCall]);

  useEffect(() => {
    if (error) dispatch(callsErrorSet(error));
  }, [error, dispatch]);

  const handleHangup = async () => {
    if (!activeCall) return;
    const finalElapsed = elapsed;
    const callId = activeCall.callId;
    const peerName = activeCall.peerName || "Participant";
    const peerUserId = activeCall.peerUserId;
    const currentBilled = billedPoints;

    let res = null;
    try {
      res = await emitWithAck("call:ended", { callId });
    } catch {
      // REST fallback if socket is disconnected/timed out so the creator never stays stuck "in_call"
      if (token) {
        await callsApi.updateStatus(token, callId, "ENDED").catch(() => null);
      }
    }

    await leaveCall();

    const durationSec =
      typeof res?.durationSec === "number" ? res.durationSec : finalElapsed;

    dispatch(
      callSummarySet({
        callId,
        peerName,
        peerUserId,
        callType: activeCall.callType || "PRIVATE_CALL",
        role: activeCall.role,
        durationSec,
        points: currentBilled,
      })
    );
    dispatch(activeCallEnded());
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => null);
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => null);
      setIsFullscreen(false);
    }
  };

  const reconnecting = useMemo(
    () =>
      connectionState === "RECONNECTING" ||
      connectionState === "DISCONNECTING",
    [connectionState]
  );

  if (!activeCall) return null;

  const peerName = activeCall.peerName || (isCreator ? "Fan" : "Creator");
  const avatarUrl =
    activeCall.peerAvatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      peerName
    )}&background=7c3aed&color=fff&size=160`;

  return (
    <div
      className="fixed inset-0 z-[1060] h-[100dvh] w-full bg-black flex flex-col overflow-hidden select-none font-sans"
      role="dialog"
      aria-modal="true"
    >
      {/* 1. TOP FLOATING BAR */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-3 sm:p-5 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none">
        {/* Left: Peer Identity & Live Connection Status */}
        <div className="flex items-center gap-3 pointer-events-auto">
          <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden bg-slate-800 ring-2 ring-purple-500/50 shadow-lg">
            <img
              src={avatarUrl}
              alt={peerName}
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight drop-shadow-md">
                {peerName}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-2xs font-semibold border border-purple-500/30">
                <span>Private Call</span>
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  remoteJoined
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span className="text-2xs sm:text-xs text-slate-300 font-medium drop-shadow-sm">
                {remoteJoined ? "Connected" : "Waiting for participant..."}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Live Timer & Free Promotional Window */}
        <div className="flex flex-col items-center pointer-events-auto">
          <div className="px-3.5 py-1.5 rounded-2xl bg-black/50 backdrop-blur-md border border-white/10 text-white font-mono font-bold text-sm sm:text-base tracking-wider shadow-lg flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>{formatDuration(elapsed)}</span>
          </div>
          {remoteJoined && <CallFreeBadge />}
        </div>

        {/* Right: Live Points Ledger & Controls */}
        <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
          {remoteJoined && (
            <div className="px-3 py-1.5 rounded-2xl bg-black/50 backdrop-blur-md border border-white/10 text-right shadow-lg">
              <span className="text-2xs text-slate-400 block font-semibold">
                {isCreator ? "Earned" : "Spent"}
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-purple-400">
                {billedPoints} pts
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 sm:p-2.5 rounded-2xl bg-black/40 hover:bg-black/70 backdrop-blur-md text-white border border-white/10 transition cursor-pointer"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? (
              <FiMinimize2 className="w-4 h-4" />
            ) : (
              <FiMaximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* 2. MAIN VIDEO STAGE (Tap small PiP to swap fullscreen view like WhatsApp) */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 w-full bg-slate-950 flex items-center justify-center overflow-hidden"
      >
        {(() => {
          const fullscreenClass =
            "absolute inset-0 z-10 w-full h-full bg-slate-950 flex items-center justify-center overflow-hidden";
          const pipClass = `absolute z-30 w-28 h-40 sm:w-36 sm:h-52 rounded-2xl overflow-hidden bg-slate-900 border-2 shadow-2xl ring-1 ring-black/40 select-none ${
            pipPos ? "" : "bottom-4 right-4 sm:bottom-6 sm:right-6"
          } ${
            isDragging
              ? "cursor-grabbing scale-105 border-purple-400/80 transition-none"
              : "cursor-pointer border-white/25 hover:scale-102 transition-all duration-200 ease-out"
          }`;
          const pipStyle = pipPos
            ? { left: `${pipPos.x}px`, top: `${pipPos.y}px`, touchAction: "none" }
            : { touchAction: "none" };

          const remoteAsPip = pipSwapped;
          const localAsPip = !pipSwapped;

          return (
            <>
              {/* Remote Video Pane */}
              <div
                ref={remoteAsPip ? pipRef : undefined}
                {...(remoteAsPip ? pipHandlers : {})}
                style={remoteAsPip ? pipStyle : undefined}
                className={remoteAsPip ? pipClass : fullscreenClass}
                title={remoteAsPip ? "Tap to switch view or drag to move" : undefined}
              >
                <div
                  ref={remoteContainerRef}
                  className="w-full h-full flex items-center justify-center pointer-events-none [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
                />

                {/* Waiting / Connecting State Placeholder */}
                {!remoteJoined && (
                  <div
                    className={`absolute inset-0 flex flex-col items-center justify-center text-center bg-slate-950 ${
                      remoteAsPip ? "p-2 space-y-2" : "p-6 space-y-4"
                    }`}
                  >
                    <div
                      className={`relative flex items-center justify-center ${
                        remoteAsPip ? "w-14 h-14" : "w-28 h-28"
                      }`}
                    >
                      <div className="absolute inset-0 rounded-full bg-purple-600/30 animate-ping" />
                      <div
                        className={`relative rounded-full overflow-hidden bg-slate-900 ring-2 ring-purple-500/60 shadow-2xl ${
                          remoteAsPip ? "w-12 h-12" : "w-24 h-24"
                        }`}
                      >
                        <img
                          src={avatarUrl}
                          alt={peerName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                    {remoteAsPip ? (
                      <span className="text-[11px] font-semibold text-slate-300 truncate max-w-full px-1">
                        Connecting…
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold text-white tracking-tight">
                          Connecting with {peerName}...
                        </h3>
                        <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                          Both sides are joining the secure Agora RTC private session.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {remoteAsPip && (
                  <div className="absolute bottom-1.5 left-2 right-2 truncate text-3xs font-bold text-white/90 drop-shadow-md pointer-events-none">
                    {peerName}
                  </div>
                )}
              </div>

              {/* Local Video Pane */}
              <div
                ref={localAsPip ? pipRef : undefined}
                {...(localAsPip ? pipHandlers : {})}
                style={localAsPip ? pipStyle : undefined}
                className={localAsPip ? pipClass : fullscreenClass}
                title={localAsPip ? "Tap to expand or drag to move" : undefined}
              >
                <div
                  ref={localContainerRef}
                  className="w-full h-full pointer-events-none [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
                />

                {/* Local Audio-Only / Camera Off indicator */}
                {(cameraOff || audioOnly) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center bg-slate-900/90 text-white">
                    <FiVideoOff
                      className={`${localAsPip ? "w-5 h-5" : "w-10 h-10"} text-slate-400 mb-1.5`}
                    />
                    <span
                      className={`${
                        localAsPip ? "text-2xs" : "text-sm"
                      } font-semibold text-slate-300`}
                    >
                      Camera Off
                    </span>
                  </div>
                )}

                {/* Local Mic Mute Overlay Badge */}
                {muted && (
                  <div
                    className={`absolute p-1 rounded-md bg-red-600/90 text-white shadow-xs pointer-events-none ${
                      localAsPip ? "top-2 left-2" : "top-20 left-4"
                    }`}
                  >
                    <FiMicOff className={localAsPip ? "w-3 h-3" : "w-4 h-4"} />
                  </div>
                )}

                <div
                  className={`absolute font-bold text-white/85 drop-shadow-md pointer-events-none ${
                    localAsPip ? "bottom-1.5 left-2 text-3xs" : "bottom-4 left-4 text-xs"
                  }`}
                >
                  You
                </div>
              </div>
            </>
          );
        })()}

        {/* Warning / Reconnecting / Low Balance Banners */}
        <div className="absolute top-20 left-4 right-4 z-20 flex flex-col items-center gap-2 pointer-events-none">
          {reconnecting && (
            <div className="pointer-events-auto px-4 py-2 rounded-2xl bg-amber-500/90 text-black text-xs font-bold flex items-center gap-2 shadow-xl backdrop-blur-md animate-pulse">
              <FiAlertTriangle className="w-4 h-4" />
              <span>Network connection lost. Reconnecting to call...</span>
            </div>
          )}

          {wallet?.lowBalance && !isCreator && (
            <div className="pointer-events-auto px-4 py-2 rounded-2xl bg-purple-600/95 text-white text-xs font-bold flex items-center gap-3 shadow-xl backdrop-blur-md">
              <span className="flex items-center gap-1.5">
                <FiAlertTriangle className="w-4 h-4 text-amber-300" />
                <span>Your balance is running low ({wallet.balance} pts remaining)</span>
              </span>
              <Link
                to="/fan/wallet"
                target="_blank"
                className="px-2.5 py-1 rounded-xl bg-white text-purple-700 text-2xs font-extrabold hover:bg-slate-100 transition no-underline flex items-center gap-1 shadow-xs"
              >
                <FiPlus className="w-3 h-3" />
                <span>Add Points</span>
              </Link>
            </div>
          )}

          {error && (
            <div className="pointer-events-auto px-4 py-2 rounded-2xl bg-red-500/90 text-white text-xs font-semibold flex items-center gap-2 shadow-xl backdrop-blur-md">
              <FiAlertTriangle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Slideout In-Call Chat Panel (compact bottom sheet on mobile so live video stays visible) */}
        {showChat && (
          <div className="absolute bottom-2 left-2.5 right-2.5 h-[44dvh] max-h-[340px] min-h-[210px] sm:top-20 sm:bottom-3 sm:left-auto sm:right-4 sm:h-auto sm:max-h-none sm:w-96 z-40 rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-slate-900/85 sm:bg-slate-900/95 backdrop-blur-xl">
            <CallChatPanel onClose={() => setShowChat(false)} />
          </div>
        )}
      </div>

      {/* 3. BOTTOM CALL CONTROLS BAR */}
      <div className="relative z-30 shrink-0 w-full pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] px-3 sm:px-4 bg-gradient-to-t from-black via-black/90 to-transparent flex items-center justify-center">
        <div className="flex items-center gap-2 sm:gap-3.5 p-2 sm:p-2.5 rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-white/15 shadow-2xl max-w-full">
          {/* Microphone Toggle Button */}
          <button
            type="button"
            onClick={toggleMute}
            className={`p-3 sm:p-3.5 rounded-2xl font-bold transition flex items-center justify-center cursor-pointer shadow-md ${
              muted
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-white/10 hover:bg-white/20 text-white"
            }`}
            title={muted ? "Unmute Microphone" : "Mute Microphone"}
            aria-label={muted ? "Unmute Microphone" : "Mute Microphone"}
          >
            {muted ? (
              <FiMicOff className="w-5 h-5" />
            ) : (
              <FiMic className="w-5 h-5 text-emerald-400" />
            )}
          </button>

          {/* Camera Toggle Button */}
          <button
            type="button"
            onClick={toggleCamera}
            disabled={audioOnly}
            className={`p-3 sm:p-3.5 rounded-2xl font-bold transition flex items-center justify-center cursor-pointer shadow-md ${
              cameraOff || audioOnly
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-white/10 hover:bg-white/20 text-white"
            }`}
            title={
              audioOnly
                ? "Audio-only mode"
                : cameraOff
                ? "Turn On Camera"
                : "Turn Off Camera"
            }
            aria-label="Toggle camera"
          >
            {cameraOff || audioOnly ? (
              <FiVideoOff className="w-5 h-5" />
            ) : (
              <FiVideo className="w-5 h-5 text-purple-400" />
            )}
          </button>

          {/* Switch Front / Back Camera Button */}
          <button
            type="button"
            onClick={flipCamera}
            disabled={cameraOff || audioOnly || switchingCamera}
            className={`p-2.5 sm:p-3.5 rounded-2xl font-bold transition flex items-center justify-center cursor-pointer shadow-md disabled:opacity-40 disabled:cursor-not-allowed ${
              cameraFacing === "environment"
                ? "bg-purple-600 hover:bg-purple-500 text-white"
                : "bg-white/10 hover:bg-white/20 text-white"
            }`}
            title={
              cameraFacing === "environment"
                ? "Switch to Front Camera"
                : "Switch to Back Camera"
            }
            aria-label="Switch front or back camera"
          >
            {switchingCamera ? (
              <FiRefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <IoCameraReverseOutline className="w-5 h-5 text-cyan-300" />
            )}
          </button>

          {/* Speaker / Remote Audio Mute Toggle */}
          <button
            type="button"
            onClick={toggleSpeaker}
            className={`p-3 sm:p-3.5 rounded-2xl font-bold transition flex items-center justify-center cursor-pointer shadow-md ${
              speakerMuted
                ? "bg-amber-600 hover:bg-amber-700 text-white"
                : "bg-white/10 hover:bg-white/20 text-white"
            }`}
            title={speakerMuted ? "Unmute Speaker" : "Mute Speaker"}
            aria-label="Toggle speaker"
          >
            {speakerMuted ? (
              <FiVolumeX className="w-5 h-5" />
            ) : (
              <FiVolume2 className="w-5 h-5 text-indigo-400" />
            )}
          </button>

          {/* In-Call Text Chat Toggle */}
          <button
            type="button"
            onClick={() => setShowChat((prev) => !prev)}
            className={`relative p-3 sm:p-3.5 rounded-2xl font-bold transition flex items-center justify-center cursor-pointer shadow-md ${
              showChat
                ? "bg-purple-600 text-white shadow-purple-600/40"
                : "bg-white/10 hover:bg-white/20 text-white"
            }`}
            title="Toggle In-Call Chat"
            aria-label="Toggle chat"
          >
            <FiMessageSquare className="w-5 h-5" />
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm">
                {unreadChatCount > 9 ? "9+" : unreadChatCount}
              </span>
            )}
          </button>

          {/* End Call Button */}
          <button
            type="button"
            onClick={handleHangup}
            className="px-5 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer shadow-lg shadow-red-600/35"
            title="End Call"
            aria-label="End Call"
          >
            <FiPhoneOff className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="hidden sm:inline">End Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default VideoCallScreen;
