import { useCallback, useEffect, useRef, useState } from "react";
import AgoraRTC from "agora-rtc-sdk-ng";
import { useSelector } from "react-redux";
import { callsApi } from "../api/client";
import { joinChannelWithProxyFallback } from "../services/agoraJoin";

const APP_ID = import.meta.env.VITE_AGORA_APP_ID?.trim();

// useAgoraCall: 1:1 private video call between two users.
// The hook owns the Agora client + local tracks. Components mount the
// returned refs into <video> placeholders.
//
// Lifecycle:
//   joinCall(callId) — fetch token, create local tracks, join Agora channel.
//   leaveCall()      — close tracks and leave the channel. Idempotent.
//   toggleMute()     — flip mic enabled state.
//   toggleCamera()   — flip camera enabled state. Falls back to audio-only
//                      if no camera is available.
//
// Token renewal is handled internally — the SDK fires
// `token-privilege-will-expire` ~30s before expiry and we silently refetch
// from POST /calls/token without interrupting the call.

const useAgoraCall = () => {
  const { token: jwt } = useSelector((state) => state.auth);

  const clientRef = useRef(null);
  const localTracksRef = useRef({ audio: null, video: null });
  const localContainerRef = useRef(null);
  const remoteContainerRef = useRef(null);
  const remoteUidRef = useRef(null);
  const currentCallIdRef = useRef(null);

  const [connectionState, setConnectionState] = useState("DISCONNECTED");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [error, setError] = useState(null);
  const [remoteJoined, setRemoteJoined] = useState(false);

  const remoteAudioTrackRef = useRef(null);
  const currentCameraIdRef = useRef(null);
  const facingModeRef = useRef("user");
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [cameraFacing, setCameraFacing] = useState("user");
  const [switchingCamera, setSwitchingCamera] = useState(false);

  // Lazy client creation — only build when actually joining a call.
  const ensureClient = useCallback(() => {
    if (clientRef.current) return clientRef.current;
    const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    clientRef.current = client;

    // Remote user published a track — subscribe and play it.
    client.on("user-published", async (user, mediaType) => {
      try {
        await client.subscribe(user, mediaType);
        remoteUidRef.current = user.uid;
        setRemoteJoined(true);
        if (mediaType === "video" && remoteContainerRef.current) {
          user.videoTrack?.play(remoteContainerRef.current);
        }
        if (mediaType === "audio") {
          remoteAudioTrackRef.current = user.audioTrack;
          user.audioTrack?.play();
        }
      } catch (err) {
        setError(`Failed to subscribe to remote user: ${err.message}`);
      }
    });

    // Peer turned a track off (e.g. camera).
    client.on("user-unpublished", (user, mediaType) => {
      if (mediaType === "audio") {
        if (remoteAudioTrackRef.current === user.audioTrack) {
          remoteAudioTrackRef.current = null;
        }
      }
    });

    client.on("user-left", (user) => {
      if (user.uid === remoteUidRef.current) {
        setRemoteJoined(false);
        remoteUidRef.current = null;
        remoteAudioTrackRef.current = null;
      }
    });

    client.on("connection-state-change", (next) => {
      setConnectionState(next);
    });

    // Renew BEFORE expiry. The SDK gives us ~30s warning.
    client.on("token-privilege-will-expire", async () => {
      try {
        const callId = currentCallIdRef.current;
        if (!callId) return;
        const { data } = await callsApi.token(jwt, { callId });
        await client.renewToken(data.data.token);
      } catch (err) {
        setError(`Token renewal failed: ${err.message}`);
      }
    });

    return client;
  }, [jwt]);

  // Build local audio + video tracks with graceful camera/mic fallback
  const createLocalTracks = useCallback(async (deviceOptions = {}) => {
    const { cameraId, microphoneId } = deviceOptions;

    // 1. Check if video devices exist before requesting camera
    let hasCamera = true;
    try {
      const cameras = await AgoraRTC.getCameras();
      if (cameras && cameras.length === 0) {
        hasCamera = false;
      }
    } catch {
      // getCameras check failed; proceed and let getUserMedia handle it
    }

    if (!hasCamera) {
      // No physical camera connected — create audio-only track immediately
      try {
        const audioTrack = await AgoraRTC.createMicrophoneAudioTrack({
          microphoneId: microphoneId || undefined,
          encoderConfig: "speech_standard",
        });
        localTracksRef.current = { audio: audioTrack, video: null };
        setAudioOnly(true);
        setError("No camera detected — connected with microphone only");
        return [audioTrack, null];
      } catch (audioErr) {
        throw new Error(
          audioErr?.code === "PERMISSION_DENIED"
            ? "Microphone permission is blocked. Please allow microphone access in your browser settings."
            : "Microphone access is required for calls."
        );
      }
    }

    try {
      const audioConfig = {
        encoderConfig: "speech_standard",
        ...(microphoneId ? { microphoneId } : {}),
      };
      const videoConfig = {
        encoderConfig: "480p_1",
        ...(cameraId ? { cameraId } : {}),
      };

      const [audioTrack, videoTrack] = await AgoraRTC.createMicrophoneAndCameraTracks(
        audioConfig,
        videoConfig
      );
      localTracksRef.current = { audio: audioTrack, video: videoTrack };
      const settings = videoTrack.getMediaStreamTrack?.()?.getSettings?.();
      currentCameraIdRef.current = settings?.deviceId || cameraId || null;
      facingModeRef.current = settings?.facingMode === "environment" ? "environment" : "user";
      setCameraFacing(facingModeRef.current);
      setAudioOnly(false);
      return [audioTrack, videoTrack];
    } catch (err) {
      // Graceful fallback to audio-only if camera fails (in use, disconnected, or permission denied)
      if (
        err?.name === "AgoraRTCException" &&
        (err.code === "DEVICE_NOT_FOUND" ||
          err.code === "PERMISSION_DENIED" ||
          err.code === "NOT_READABLE")
      ) {
        try {
          const audioTrack = await AgoraRTC.createMicrophoneAudioTrack({
            microphoneId: microphoneId || undefined,
            encoderConfig: "speech_standard",
          });
          localTracksRef.current = { audio: audioTrack, video: null };
          setAudioOnly(true);
          setError(
            err.code === "DEVICE_NOT_FOUND"
              ? "No camera found — joining as audio-only"
              : err.code === "NOT_READABLE"
              ? "Camera is in use by another app or browser — joining as audio-only"
              : "Camera permission denied — joining as audio-only"
          );
          return [audioTrack, null];
        } catch (audioErr) {
          throw new Error(
            audioErr?.code === "PERMISSION_DENIED"
              ? "Microphone permission is blocked. Please allow microphone access in your browser settings."
              : "Microphone access is required for calls"
          );
        }
      }
      throw err;
    }
  }, []);

  const joinCall = useCallback(
    async (callId, deviceOptions = {}) => {
      if (!APP_ID) {
        setError("VITE_AGORA_APP_ID is not configured");
        return;
      }
      if (!jwt) {
        setError("Not authenticated");
        return;
      }
      // Mic/camera (getUserMedia) require a secure context.
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError(
          "Calls need a secure (HTTPS) connection. On your phone, open the app using the https:// link — not the http:// IP address."
        );
        return;
      }

      setError(null);
      currentCallIdRef.current = callId;

      try {
        // 1) Fetch a freshly signed token bound to this call.
        const { data } = await callsApi.token(jwt, { callId });
        const { token, uid, channelName } = data.data;

        // 2) Spin up the client and create local tracks with selected devices.
        const client = ensureClient();
        const [audioTrack, videoTrack] = await createLocalTracks(deviceOptions);

        // 3) Join the Agora channel with Cloud Proxy fallback.
        await joinChannelWithProxyFallback(client, {
          appId: APP_ID,
          channelName,
          token,
          uid,
        });

        // 4) Publish whatever tracks we created (audio always, video if available).
        const tracksToPublish = [audioTrack, videoTrack].filter(Boolean);
        await client.publish(tracksToPublish);

        // 5) Render the local video preview.
        if (videoTrack && localContainerRef.current) {
          videoTrack.play(localContainerRef.current);
        }
      } catch (err) {
        const aborted =
          err?.code === "OPERATION_ABORTED" ||
          /cancel token canceled/i.test(err?.message || "");
        if (!aborted) {
          setError(err.response?.data?.message || err.message || "Failed to join call");
          await leaveCall().catch(() => null);
        }
      }
    },
    [jwt, ensureClient, createLocalTracks]
  );

  // Idempotent. Closes tracks, leaves the channel, resets state.
  const leaveCall = useCallback(async () => {
    const { audio, video } = localTracksRef.current;
    try {
      if (audio) {
        audio.stop();
        audio.close();
      }
      if (video) {
        video.stop();
        video.close();
      }
    } catch {
      // ignore — close() is best-effort
    }
    localTracksRef.current = { audio: null, video: null };
    remoteAudioTrackRef.current = null;

    const client = clientRef.current;
    if (client) {
      try {
        await client.leave();
      } catch {
        // ignore — leave() throws if not joined
      }
    }
    setRemoteJoined(false);
    setMuted(false);
    setCameraOff(false);
    setSpeakerMuted(false);
    setCameraFacing("user");
    setSwitchingCamera(false);
    currentCameraIdRef.current = null;
    facingModeRef.current = "user";
    currentCallIdRef.current = null;
  }, []);

  const toggleMute = useCallback(() => {
    const audio = localTracksRef.current.audio;
    if (!audio) return;
    const next = !muted;
    audio.setEnabled(!next);
    setMuted(next);
  }, [muted]);

  const toggleCamera = useCallback(() => {
    const video = localTracksRef.current.video;
    if (!video) return;
    const next = !cameraOff;
    video.setEnabled(!next);
    setCameraOff(next);
  }, [cameraOff]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((prev) => {
      const next = !prev;
      if (remoteAudioTrackRef.current?.setVolume) {
        remoteAudioTrackRef.current.setVolume(next ? 0 : 100);
      }
      return next;
    });
  }, []);

  const switchCamera = useCallback(async (deviceId) => {
    const video = localTracksRef.current.video;
    if (video && typeof video.setDevice === "function") {
      try {
        await video.setDevice(deviceId);
        currentCameraIdRef.current = deviceId;
      } catch (err) {
        setError(`Failed to switch camera: ${err.message}`);
      }
    }
  }, []);

  // Toggle between front ("user") and back ("environment") camera during a video call.
  const flipCamera = useCallback(async () => {
    const video = localTracksRef.current.video;
    if (!video || cameraOff || audioOnly || switchingCamera) return;

    const nextFacing = facingModeRef.current === "user" ? "environment" : "user";
    setSwitchingCamera(true);
    setError(null);

    try {
      const cameras = await AgoraRTC.getCameras().catch(() => []);
      const activeId =
        video.getMediaStreamTrack?.()?.getSettings?.()?.deviceId ||
        currentCameraIdRef.current;

      const labelPattern =
        nextFacing === "environment"
          ? /back|rear|environment/i
          : /front|user|face/i;

      let target = cameras.find(
        (cam) => cam.deviceId !== activeId && labelPattern.test(cam.label || "")
      );

      if (!target && cameras.length > 1) {
        const currentIdx = cameras.findIndex((cam) => cam.deviceId === activeId);
        target = cameras[(currentIdx + 1) % cameras.length];
      }

      if (target && typeof video.setDevice === "function") {
        try {
          await video.setDevice(target.deviceId);
          currentCameraIdRef.current = target.deviceId;
          facingModeRef.current = nextFacing;
          setCameraFacing(nextFacing);
          return;
        } catch {
          // Fall through to facingMode track replacement if setDevice fails on mobile WebView.
        }
      }

      // Fallback: replace the published video track using facingMode constraint.
      const client = clientRef.current;
      const newVideo = await AgoraRTC.createCameraVideoTrack({
        encoderConfig: "480p_1",
        facingMode: nextFacing,
      });

      if (client) {
        await client.unpublish(video).catch(() => null);
      }
      video.stop();
      video.close();

      localTracksRef.current.video = newVideo;
      const settings = newVideo.getMediaStreamTrack?.()?.getSettings?.();
      currentCameraIdRef.current = settings?.deviceId || null;
      facingModeRef.current = nextFacing;
      setCameraFacing(nextFacing);

      if (localContainerRef.current) {
        newVideo.play(localContainerRef.current);
      }
      if (client) {
        await client.publish(newVideo);
      }
    } catch (err) {
      setError(`Unable to switch camera: ${err.message || "only one camera available"}`);
    } finally {
      setSwitchingCamera(false);
    }
  }, [cameraOff, audioOnly, switchingCamera]);

  const switchMicrophone = useCallback(async (deviceId) => {
    const audio = localTracksRef.current.audio;
    if (audio && typeof audio.setDevice === "function") {
      try {
        await audio.setDevice(deviceId);
      } catch (err) {
        setError(`Failed to switch microphone: ${err.message}`);
      }
    }
  }, []);

  // Safety net: if component unmounts mid-call, leave channel.
  useEffect(() => {
    return () => {
      leaveCall();
    };
  }, [leaveCall]);

  return {
    joinCall,
    leaveCall,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    speakerMuted,
    switchCamera,
    flipCamera,
    cameraFacing,
    switchingCamera,
    switchMicrophone,
    localContainerRef,
    remoteContainerRef,
    connectionState,
    muted,
    cameraOff,
    audioOnly,
    remoteJoined,
    error,
  };
};

export default useAgoraCall;
