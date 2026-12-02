import { useCallback, useEffect, useRef, useState } from "react";
import AgoraRTC from "agora-rtc-sdk-ng";
import { useSelector } from "react-redux";
import { callsApi } from "../api/client";
import { getSocket, onSocketInstanceChange } from "../services/socket";
import { joinChannelWithProxyFallback } from "../services/agoraJoin";
import { flipAgoraVideoTrack } from "../services/agoraCamera";

const APP_ID = import.meta.env.VITE_AGORA_APP_ID?.trim();

// Surfaced when even the Cloud Proxy fallback can't reach Agora in time.
const STREAM_JOIN_TIMEOUT_MESSAGE =
  "Couldn't connect to the streaming servers (timed out). Check your network/VPN, and that the backend's AGORA_APP_CERTIFICATE matches the Agora project.";

// useAgoraStream powers BOTH ends of a livestream:
//   - host  : startStream(callId) — publish camera+mic to the channel
//   - viewer: joinStream(callId)  — subscribe to the host's tracks
//
// Agora's "live" mode uses host/audience roles (not symmetric publishers
// like RTC mode). The role we pass to setClientRole is what controls
// publish permission; the token role from our backend mirrors it.
//
// viewerCount is approximate — Agora's RTC SDK exposes remote-user join/leave
// events but not a server-authoritative count. We compute it locally as
// "number of known remote users". For a real count, wire up Agora REST API
// or our own counter via a presence socket room — out of scope for MVP.

const useAgoraStream = () => {
  const { token: jwt } = useSelector((state) => state.auth);

  const clientRef = useRef(null);
  const localTracksRef = useRef({ audio: null, video: null });
  const containerRef = useRef(null);
  const currentCallIdRef = useRef(null);
  const roleRef = useRef(null); // "host" | "audience"
  const operationIdRef = useRef(0);
  const previewTimerRef = useRef(null);
  const isPreviewRef = useRef(false);
  const currentCameraIdRef = useRef(null);
  const facingModeRef = useRef("user");

  const [viewerCount, setViewerCount] = useState(0);
  const [connectionState, setConnectionState] = useState("DISCONNECTED");
  const [error, setError] = useState(null);
  const [hostJoined, setHostJoined] = useState(false);
  const [cameraFacing, setCameraFacing] = useState("user");
  const [switchingCamera, setSwitchingCamera] = useState(false);
  // Set when the browser blocks audio autoplay (very common for audience: the
  // remote audio track arrives in an async callback, outside the click that
  // started watching, so the browser refuses to auto-play sound). The UI shows
  // a "tap to unmute" control that calls resumeAudio() from a real gesture.
  const [audioBlocked, setAudioBlocked] = useState(false);
  // Free-preview state for non-subscribing viewers.
  //   active     — currently inside the free window (countdown running)
  //   secondsLeft— what the countdown shows
  //   ended      — window elapsed (or already spent): show the subscribe wall
  const [preview, setPreview] = useState(null);

  const ensureClient = useCallback((role) => {
    if (clientRef.current) return clientRef.current;
    const client = AgoraRTC.createClient({ mode: "live", codec: "vp8", role });
    clientRef.current = client;

    // Global (SDK-wide) hook: fires when the browser blocks audio autoplay.
    // We flip a flag so the player can surface a "tap to unmute" button; the
    // actual (re)play happens in resumeAudio() on that user gesture.
    AgoraRTC.onAutoplayFailed = () => setAudioBlocked(true);

    client.on("user-published", async (user, mediaType) => {
      console.log("[agora VIEWER] user-published:", mediaType, "from uid", user.uid);
      try {
        await client.subscribe(user, mediaType);
        if (mediaType === "video") {
          setHostJoined(true);
          if (containerRef.current) user.videoTrack?.play(containerRef.current);
        }
        if (mediaType === "audio") {
          // play() may reject if autoplay is blocked; onAutoplayFailed also
          // fires. Either way, mark blocked so the UI can prompt a tap.
          console.log("[agora VIEWER] subscribed audio, track:", !!user.audioTrack,
            "— calling play()");
          try {
            user.audioTrack?.play();
            user.audioTrack?.setVolume?.(100);
          } catch (e) {
            console.warn("[agora VIEWER] audio play() threw:", e?.message);
            setAudioBlocked(true);
          }
          // Diagnostic: sample the INCOMING audio level for ~10s. If this is
          // > 0 while the creator speaks, sound is arriving with real signal
          // and the issue is the viewer's output device/volume — not delivery.
          if (user.audioTrack?.getVolumeLevel) {
            let n = 0;
            const vi = setInterval(() => {
              console.log("[agora VIEWER] 🔊 incoming audio level:", user.audioTrack.getVolumeLevel().toFixed(3));
              if (++n >= 10) clearInterval(vi);
            }, 1000);
          }
        }
      } catch (err) {
        console.error("[agora VIEWER] subscribe failed:", mediaType, err?.message);
        setError(`Failed to subscribe: ${err.message}`);
      }
    });

    client.on("user-left", (user) => {
      if (roleRef.current === "audience") setHostJoined(false);
    });

    client.on("connection-state-change", (next) => setConnectionState(next));

    client.on("token-privilege-will-expire", async () => {
      // Free previews intentionally cap the token at previewSeconds; the
      // countdown timer handles ending at 0s, so don't fire a doomed renewal.
      if (isPreviewRef.current) return;
      try {
        const callId = currentCallIdRef.current;
        if (!callId) return;
        const role = roleRef.current === "host" ? "publisher" : "subscriber";
        const { data } = await callsApi.token(jwt, { callId, role });
        await client.renewToken(data.data.token);
      } catch (err) {
        // 402 = subscription required / preview exhausted — show paywall instead of error.
        if (err?.response?.status === 402) {
          if (previewTimerRef.current) {
            clearInterval(previewTimerRef.current);
            previewTimerRef.current = null;
          }
          isPreviewRef.current = false;
          setPreview({ active: false, secondsLeft: 0, ended: true });
          client.leave().catch(() => null);
          return;
        }
        setError(`Token renewal failed: ${err.message}`);
      }
    });

    return client;
  }, [jwt]);

  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const stopOrLeave = useCallback(async () => {
    // Invalidate any in-flight start/join operation to avoid stale async
    // continuations setting errors after a deliberate cleanup.
    operationIdRef.current += 1;
    // Stop the preview countdown, but DON'T clear `preview` itself: when the
    // window lapses we leave the channel on purpose and the paywall must stay
    // on screen afterwards.
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    isPreviewRef.current = false;
    const { audio, video } = localTracksRef.current;
    try {
      if (audio) { audio.stop(); audio.close(); }
      if (video) { video.stop(); video.close(); }
    } catch { /* ignore */ }
    localTracksRef.current = { audio: null, video: null };

    const client = clientRef.current;
    if (client) {
      try { await client.leave(); } catch { /* ignore */ }
    }
    
    // Notify socket server
    const callId = currentCallIdRef.current;
    if (callId) {
      getSocket()?.emit("stream:leave", { callId });
    }

    setHostJoined(false);
    setViewerCount(0);
    currentCallIdRef.current = null;
    roleRef.current = null;
    setIsMuted(false);
    setIsCameraOff(false);
    setCameraFacing("user");
    setSwitchingCamera(false);
    currentCameraIdRef.current = null;
    facingModeRef.current = "user";
  }, []);

  const endStream = stopOrLeave;
  const leaveStream = stopOrLeave;

  // HOST: create tracks, join as host, publish. Resolves true once published,
  // false on any failure (the reason is already in `error`) — callers must
  // check it, since failures are handled here rather than thrown.
  const startStream = useCallback(
    async (callId) => {
      if (!APP_ID) {
        setError("VITE_AGORA_APP_ID is not configured");
        return false;
      }
      // Camera/mic + WebRTC require a secure context. Opening the app over a
      // plain http:// LAN IP (instead of the https:// link) silently disables
      // WebRTC, which otherwise looks like an endless "Connecting…".
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError(
          "Streaming needs a secure (HTTPS) connection. On your phone, open the app using the https:// link — not the http:// IP address."
        );
        return false;
      }
      setError(null);
      currentCallIdRef.current = callId;
      roleRef.current = "host";

      try {
        const { data } = await callsApi.token(jwt, { callId, role: "publisher" });
        const { token, uid, channelName } = data.data;

        const client = ensureClient("host");
        await client.setClientRole("host");

        // Higher-quality encoder for streams vs 1:1 calls.
        const [audioTrack, videoTrack] = await AgoraRTC.createMicrophoneAndCameraTracks(
          { encoderConfig: "music_standard" },
          { encoderConfig: "720p_1" }
        );
        localTracksRef.current = { audio: audioTrack, video: videoTrack };
        const settings = videoTrack.getMediaStreamTrack?.()?.getSettings?.();
        currentCameraIdRef.current = settings?.deviceId || null;
        facingModeRef.current = settings?.facingMode === "environment" ? "environment" : "user";
        setCameraFacing(facingModeRef.current);
        console.log("[agora HOST] created tracks — audio:", !!audioTrack,
          "enabled:", audioTrack?.enabled,
          "muted:", audioTrack?.muted,
          "mic label:", audioTrack?.getTrackLabel?.());

        await joinChannelWithProxyFallback(
          client,
          { appId: APP_ID, channelName, token, uid },
          { timeoutMessage: STREAM_JOIN_TIMEOUT_MESSAGE }
        );
        await client.publish([audioTrack, videoTrack]);
        console.log("[agora HOST] published [audio, video].");

        // Diagnostic: sample the mic INPUT level for ~10s. Speak now — if this
        // stays ~0.000 the mic is capturing silence (muted / wrong device),
        // which is why viewers hear nothing even though audio "plays".
        if (audioTrack?.getVolumeLevel) {
          let n = 0;
          const vi = setInterval(() => {
            console.log("[agora HOST] 🎤 mic input level:", audioTrack.getVolumeLevel().toFixed(3));
            if (++n >= 10) clearInterval(vi);
          }, 1000);
        }

        if (containerRef.current) videoTrack.play(containerRef.current);
        
        // Notify socket server to track viewer count
        getSocket()?.emit("stream:join", { callId });
        return true;
      } catch (err) {
        // NOT_READABLE: the camera exists and is permitted but the OS won't
        // open it — another app/browser is holding it, or the device dropped
        // off the bus mid-start. No audio-only fallback here: a stream without
        // video isn't a stream.
        setError(
          err?.code === "NOT_READABLE"
            ? "Couldn't start your camera. Close any other app or browser using it and try again — if nothing else is using it, check the camera privacy key or restart your computer."
            : err.message || "Failed to start stream"
        );
        await endStream().catch(() => null);
        return false;
      }
    },
    [jwt, ensureClient, endStream]
  );

  // VIEWER: join as audience (no publish).
  const joinStream = useCallback(
    async (callId) => {
      if (!APP_ID) {
        setError("VITE_AGORA_APP_ID is not configured");
        return;
      }
      if (!jwt) {
        setError("Not authenticated");
        return;
      }
      // A viewer doesn't capture media, but Agora's WebRTC receive path still
      // needs a secure context. On an insecure origin (http:// LAN IP) the join
      // never completes and the UI sits on "Connecting…" forever — surface why.
      if (!window.isSecureContext) {
        setError(
          "Watching streams needs a secure (HTTPS) connection. On your phone, open the app using the https:// link — not the http:// IP address."
        );
        return;
      }

      const operationId = ++operationIdRef.current;
      setError(null);
      currentCallIdRef.current = callId;
      roleRef.current = "audience";

      try {
        const { data } = await callsApi.token(jwt, { callId, role: "subscriber" });
        if (operationId !== operationIdRef.current) return;
        const { token, uid, channelName, isPreview, previewSeconds } = data.data;

        const client = ensureClient("audience");
        await client.setClientRole("audience");
        await joinChannelWithProxyFallback(
          client,
          { appId: APP_ID, channelName, token, uid },
          { timeoutMessage: STREAM_JOIN_TIMEOUT_MESSAGE }
        );
        if (operationId !== operationIdRef.current) {
          await client.leave().catch(() => null);
        }

        // Free preview for non-subscribers. The server already capped the token
        // at previewSeconds, so the stream WILL stop on its own — this timer
        // only drives the UI, leaving on cue so the viewer sees a paywall
        // rather than a silent freeze. Subscribers never get isPreview.
        if (isPreview && previewSeconds > 0) {
          isPreviewRef.current = true;
          setPreview({ active: true, secondsLeft: previewSeconds, ended: false });
          previewTimerRef.current = setInterval(() => {
            setPreview((p) => {
              if (!p?.active) return p;
              const secondsLeft = p.secondsLeft - 1;
              if (secondsLeft <= 0) {
                clearInterval(previewTimerRef.current);
                leaveStream().catch(() => null);
                return { active: false, secondsLeft: 0, ended: true };
              }
              return { ...p, secondsLeft };
            });
          }, 1000);
        }

        // Notify socket server to track viewer count
        getSocket()?.emit("stream:join", { callId });
      } catch (err) {
        if (operationId !== operationIdRef.current) return;
        if (err?.code === "OPERATION_ABORTED") return;

        // 402 + SUBSCRIPTION_REQUIRED = the preview was already spent (or
        // previews are switched off). Not an error to shout about — it's the
        // paywall, so surface it as such rather than as a failure.
        const res = err?.response?.data;
        if (err?.response?.status === 402) {
          setPreview({ active: false, secondsLeft: 0, ended: true });
          return;
        }
        setError(res?.message || err.message || "Failed to join stream");
        await leaveStream().catch(() => null);
      }
    },
    [jwt, ensureClient, leaveStream]
  );

  const toggleAudio = useCallback(async () => {
    const track = localTracksRef.current.audio;
    if (!track) return;
    try {
      const newState = !isMuted;
      await track.setEnabled(!newState);
      setIsMuted(newState);
    } catch (err) {
      setError(`Failed to toggle audio: ${err.message}`);
    }
  }, [isMuted]);

  const toggleVideo = useCallback(async () => {
    const track = localTracksRef.current.video;
    if (!track) return;
    try {
      const newState = !isCameraOff;
      await track.setEnabled(!newState);
      setIsCameraOff(newState);
    } catch (err) {
      setError(`Failed to toggle video: ${err.message}`);
    }
  }, [isCameraOff]);

  const flipCamera = useCallback(async () => {
    const video = localTracksRef.current.video;
    if (!video || isCameraOff || switchingCamera) return;

    const nextFacing = facingModeRef.current === "user" ? "environment" : "user";
    setSwitchingCamera(true);
    setError(null);

    try {
      const result = await flipAgoraVideoTrack({
        client: clientRef.current,
        videoTrack: video,
        containerEl: containerRef.current,
        currentCameraId: currentCameraIdRef.current,
        nextFacing,
        encoderConfig: "720p_1",
      });
      localTracksRef.current.video = result.videoTrack;
      currentCameraIdRef.current = result.cameraId;
      facingModeRef.current = result.facing;
      setCameraFacing(result.facing);
    } catch (err) {
      setError(`Unable to switch camera: ${err.message || "only one camera available"}`);
    } finally {
      setSwitchingCamera(false);
    }
  }, [isCameraOff, switchingCamera]);

  // Called from a real user gesture (tap the "enable sound" button). Replays
  // every remote user's audio track, which the browser now allows because we're
  // inside a click handler, then clears the blocked flag.
  const resumeAudio = useCallback(() => {
    const client = clientRef.current;
    if (client) {
      client.remoteUsers.forEach((u) => {
        try { u.audioTrack?.play(); } catch { /* ignore */ }
      });
    }
    setAudioBlocked(false);
  }, []);

  // Viewer count. Rebinds if the socket instance is ever replaced — a listener
  // left on a discarded socket would freeze the count at its last value.
  useEffect(() => {
    const handleCount = ({ callId, count }) => {
      if (callId === currentCallIdRef.current) {
        setViewerCount(count);
      }
    };

    let bound = null;
    const bind = (socket) => {
      if (bound === socket) return;
      bound?.off("stream:viewer_count", handleCount);
      bound = socket;
      bound?.on("stream:viewer_count", handleCount);
    };

    bind(getSocket());
    const unsubscribe = onSocketInstanceChange(bind);
    return () => {
      unsubscribe();
      bind(null);
    };
  }, []);

  useEffect(() => () => { stopOrLeave(); }, [stopOrLeave]);

  return {
    startStream,
    joinStream,
    endStream,
    leaveStream,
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
    hostJoined,
    error,
    audioBlocked,
    resumeAudio,
    preview,
  };
};

export default useAgoraStream;
