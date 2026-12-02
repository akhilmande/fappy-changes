import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiAlertCircle,
  FiCheck,
  FiClock,
  FiCreditCard,
  FiX,
  FiRefreshCw,
} from "react-icons/fi";

function CallConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  creator,
  freeSeconds = 0,
}) {
  const { balance } = useSelector((state) => state.wallet);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const animFrameRef = useRef(null);

  const [videoDevices, setVideoDevices] = useState([]);
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState("");
  const [selectedMic, setSelectedMic] = useState("");

  const [cameraActive, setCameraActive] = useState(true);
  const [micActive, setMicActive] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 100
  const [deviceError, setDeviceError] = useState(null);
  const [loadingDevices, setLoadingDevices] = useState(false);

  // Stop preview streams and cleanup Web Audio
  const stopPreview = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {
        /* ignore */
      }
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setAudioLevel(0);
  };

  // Enumerate devices & initialize temporary preview stream
  const initPreview = async (camId = selectedCamera, micId = selectedMic) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setDeviceError("Media devices are not supported on this browser.");
      return;
    }

    setLoadingDevices(true);
    setDeviceError(null);
    stopPreview();

    try {
      const constraints = {
        video: camId ? { deviceId: { exact: camId } } : true,
        audio: micId ? { deviceId: { exact: micId } } : true,
      };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (camErr) {
        // If camera fails, try audio only
        console.warn("[CallConfirmation] Camera failed, trying audio only:", camErr);
        stream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: micId ? { deviceId: { exact: micId } } : true,
        });
        setCameraActive(false);
        setDeviceError("Camera unavailable — previewing microphone only.");
      }

      streamRef.current = stream;

      if (videoRef.current && stream.getVideoTracks().length > 0) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => null);
        setCameraActive(true);
      }

      // Setup audio level meter
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        setMicActive(true);
        try {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (AudioContext) {
            const ctx = new AudioContext();
            audioContextRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const checkVolume = () => {
              if (!analyser) return;
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) {
                sum += dataArray[i];
              }
              const average = sum / dataArray.length;
              setAudioLevel(Math.min(100, Math.round((average / 128) * 100)));
              animFrameRef.current = requestAnimationFrame(checkVolume);
            };
            checkVolume();
          }
        } catch (audioErr) {
          console.warn("[CallConfirmation] Audio level meter failed:", audioErr);
        }
      }

      // Populate device list
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const cams = allDevices.filter((d) => d.kind === "videoinput");
      const mics = allDevices.filter((d) => d.kind === "audioinput");

      setVideoDevices(cams);
      setAudioDevices(mics);

      if (!camId && cams[0]) setSelectedCamera(cams[0].deviceId);
      if (!micId && mics[0]) setSelectedMic(mics[0].deviceId);
    } catch (err) {
      console.error("[CallConfirmation] Device init error:", err);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setDeviceError("Camera or microphone permission was blocked in your browser.");
      } else {
        setDeviceError(err.message || "Failed to access camera or microphone.");
      }
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      initPreview();
    } else {
      stopPreview();
    }
    return () => {
      stopPreview();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Toggle preview camera
  const togglePreviewCamera = () => {
    if (!streamRef.current) return;
    const vTrack = streamRef.current.getVideoTracks()[0];
    if (vTrack) {
      vTrack.enabled = !cameraActive;
      setCameraActive(!cameraActive);
    }
  };

  // Toggle preview microphone
  const togglePreviewMic = () => {
    if (!streamRef.current) return;
    const aTrack = streamRef.current.getAudioTracks()[0];
    if (aTrack) {
      aTrack.enabled = !micActive;
      setMicActive(!micActive);
    }
  };

  const handleDeviceChange = (camId, micId) => {
    setSelectedCamera(camId);
    setSelectedMic(micId);
    initPreview(camId, micId);
  };

  const handleConfirmCall = () => {
    stopPreview();
    onConfirm({
      cameraId: selectedCamera,
      microphoneId: selectedMic,
    });
  };

  if (!isOpen || !creator) return null;

  const ratePerMinute = Number(creator.ratePerMinute ?? 0);
  const currentBalance = Number(balance ?? 0);
  const hasFreePromo = Number(freeSeconds) > 0;
  const isAffordable = hasFreePromo || ratePerMinute <= 0 || currentBalance >= ratePerMinute;
  const estimatedMinutes = ratePerMinute > 0 ? Math.floor(currentBalance / ratePerMinute) : "Unlimited";

  return (
    <div
      className="fixed inset-0 z-[1060] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-lg bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <FiVideo className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Private 1:1 Video Call
              </h2>
              <p className="text-2xs text-[var(--muted-text)]">
                Pre-call device preview & verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Creator Profile Summary Card */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 rounded-full overflow-hidden bg-slate-200 ring-2 ring-purple-500/30">
                <img
                  src={
                    creator.avatarUrl ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(
                      creator.name || "Creator"
                    )}&background=7c3aed&color=fff`
                  }
                  alt={creator.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-extrabold text-sm text-[var(--text-primary)]">
                    {creator.name}
                  </h3>
                  <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[9px]">
                    <FiCheck className="stroke-[3]" />
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Available Now</span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <span className="text-2xs uppercase tracking-wider text-[var(--muted-text)] block font-semibold">
                Rate
              </span>
              <span className="text-sm font-extrabold text-purple-600 dark:text-purple-400">
                {ratePerMinute > 0 ? `${ratePerMinute} pts / min` : "Free"}
              </span>
            </div>
          </div>

          {/* Pricing & Balance Overview */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
              <div className="flex items-center gap-1.5 text-2xs text-[var(--muted-text)] font-semibold mb-1">
                <FiCreditCard className="w-3.5 h-3.5 text-purple-500" />
                <span>Your Balance</span>
              </div>
              <span className="text-base font-extrabold text-[var(--text-primary)]">
                {currentBalance.toLocaleString()} pts
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
              <div className="flex items-center gap-1.5 text-2xs text-[var(--muted-text)] font-semibold mb-1">
                <FiClock className="w-3.5 h-3.5 text-emerald-500" />
                <span>Est. Call Time</span>
              </div>
              <span className="text-base font-extrabold text-[var(--text-primary)]">
                {typeof estimatedMinutes === "number"
                  ? `${estimatedMinutes} min`
                  : estimatedMinutes}
              </span>
            </div>
          </div>

          {/* Promotional Free Badge (if applicable) */}
          {hasFreePromo && (
            <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-700 dark:text-purple-300 flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white font-bold text-2xs">
                PROMO
              </span>
              <span>
                Your first {Math.round(freeSeconds / 60)} min is free with this creator!
              </span>
            </div>
          )}

          {/* Insufficient Balance Alert */}
          {!isAffordable && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
              <FiAlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  Insufficient Points
                </p>
                <p className="text-[var(--muted-text)] leading-relaxed">
                  You need at least {ratePerMinute} pts to start a 1-minute video call.
                </p>
                <Link
                  to="/fan/wallet"
                  className="inline-block font-semibold text-purple-600 dark:text-purple-400 hover:underline pt-1 cursor-pointer"
                >
                  Top up wallet &rarr;
                </Link>
              </div>
            </div>
          )}

          {/* Device Hardware Preview Box */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                Camera & Mic Check
              </span>
              <button
                type="button"
                onClick={() => initPreview()}
                disabled={loadingDevices}
                className="text-2xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <FiRefreshCw className={`w-3 h-3 ${loadingDevices ? "animate-spin" : ""}`} />
                <span>Refresh Devices</span>
              </button>
            </div>

            {/* Video Preview Box */}
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-[var(--border-main)] flex items-center justify-center shadow-inner">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover mirror ${
                  !cameraActive ? "hidden" : ""
                }`}
                style={{ transform: "scaleX(-1)" }}
              />

              {!cameraActive && (
                <div className="text-center p-4 space-y-1">
                  <FiVideoOff className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-xs text-slate-400 font-medium">Camera is turned off</p>
                </div>
              )}

              {/* Floating Quick Media Controls */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={togglePreviewCamera}
                    className={`p-2 rounded-xl text-xs font-semibold backdrop-blur-md transition cursor-pointer ${
                      cameraActive
                        ? "bg-black/60 text-white hover:bg-black/80"
                        : "bg-red-600 text-white"
                    }`}
                    title={cameraActive ? "Turn off camera" : "Turn on camera"}
                  >
                    {cameraActive ? <FiVideo className="w-4 h-4" /> : <FiVideoOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={togglePreviewMic}
                    className={`p-2 rounded-xl text-xs font-semibold backdrop-blur-md transition cursor-pointer ${
                      micActive
                        ? "bg-black/60 text-white hover:bg-black/80"
                        : "bg-red-600 text-white"
                    }`}
                    title={micActive ? "Mute mic" : "Unmute mic"}
                  >
                    {micActive ? <FiMic className="w-4 h-4" /> : <FiMicOff className="w-4 h-4" />}
                  </button>
                </div>

                {/* Audio Level VU Meter */}
                {micActive && (
                  <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/60 backdrop-blur-md pointer-events-auto">
                    <FiMic className="w-3 h-3 text-emerald-400" />
                    <div className="w-12 h-1.5 bg-white/20 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${audioLevel}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {deviceError && (
              <p className="text-2xs text-amber-500 flex items-center gap-1 font-medium">
                <FiAlertCircle className="w-3 h-3 shrink-0" />
                <span>{deviceError}</span>
              </p>
            )}

            {/* Device Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              <div>
                <label className="block text-2xs font-semibold text-[var(--muted-text)] mb-1">
                  Camera
                </label>
                <select
                  value={selectedCamera}
                  onChange={(e) => handleDeviceChange(e.target.value, selectedMic)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] text-xs focus:outline-hidden focus:ring-1 focus:ring-purple-500"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">No Camera Found</option>
                  ) : (
                    videoDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-2xs font-semibold text-[var(--muted-text)] mb-1">
                  Microphone
                </label>
                <select
                  value={selectedMic}
                  onChange={(e) => handleDeviceChange(selectedCamera, e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] text-xs focus:outline-hidden focus:ring-1 focus:ring-purple-500"
                >
                  {audioDevices.length === 0 ? (
                    <option value="">No Microphone Found</option>
                  ) : (
                    audioDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Microphone ${i + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div className="p-4 border-t border-[var(--border-main)] bg-[var(--surface-soft)]/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirmCall}
            disabled={!isAffordable}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-md ${
              isAffordable
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-600/25 active:scale-95"
                : "bg-slate-300 dark:bg-slate-700 text-slate-400 cursor-not-allowed"
            }`}
          >
            <FiVideo className="w-4 h-4" />
            <span>Start Video Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallConfirmationModal;
