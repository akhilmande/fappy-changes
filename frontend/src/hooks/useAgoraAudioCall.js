import { useCallback, useEffect, useRef, useState } from "react";
import AgoraRTC from "agora-rtc-sdk-ng";
import { useSelector } from "react-redux";
import { callsApi } from "../api/client";
import { joinChannelWithProxyFallback } from "../services/agoraJoin";

const APP_ID = import.meta.env.VITE_AGORA_APP_ID?.trim();

// useAgoraAudioCall: 1:1 audio-only call between two users.
//
// Unlike useAgoraCall this hook never requests a camera. The mic is the
// only local track; the remote side's audio plays directly through the
// browser (no DOM container needed). Token renewal mirrors the video hook.
//
// Lifecycle:
//   joinCall(callId) — fetch token, create mic track, join channel.
//   leaveCall()      — close mic + leave. Idempotent.
//   toggleMute()     — flip mic enabled state.
//   toggleSpeaker()  — flip remote-audio playback (lets the user "mute" the
//                      other side without leaving the call).

const useAgoraAudioCall = () => {
  const { token: jwt } = useSelector((state) => state.auth);

  const clientRef = useRef(null);
  const localAudioRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteUidRef = useRef(null);
  const currentCallIdRef = useRef(null);

  const [connectionState, setConnectionState] = useState("DISCONNECTED");
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [remoteJoined, setRemoteJoined] = useState(false);
  const [remoteSpeaking, setRemoteSpeaking] = useState(false);
  const [error, setError] = useState(null);
  // 0-100 from Agora's network-quality event. -1 means we don't have a
  // reading yet; the UI should show "—".
  const [networkQuality, setNetworkQuality] = useState(-1);

  const ensureClient = useCallback(() => {
    if (clientRef.current) return clientRef.current;
    const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    clientRef.current = client;

    client.on("user-published", async (user, mediaType) => {
      try {
        await client.subscribe(user, mediaType);
        if (mediaType === "audio") {
          remoteUidRef.current = user.uid;
          remoteAudioRef.current = user.audioTrack;
          if (speakerOn) user.audioTrack?.play();
          setRemoteJoined(true);
        }
      } catch (err) {
        setError(`Failed to subscribe to remote audio: ${err.message}`);
      }
    });

    client.on("user-unpublished", (user, mediaType) => {
      if (mediaType === "audio" && user.uid === remoteUidRef.current) {
        setRemoteSpeaking(false);
      }
    });

    client.on("user-left", (user) => {
      if (user.uid === remoteUidRef.current) {
        setRemoteJoined(false);
        setRemoteSpeaking(false);
        remoteAudioRef.current = null;
        remoteUidRef.current = null;
      }
    });

    client.on("connection-state-change", (next) => setConnectionState(next));

    // Quality goes 0 (unknown) ... 6 (down). Map to a 0-100 scale where
    // higher = better for the indicator UI.
    client.on("network-quality", (stats) => {
      const q = Math.max(stats.uplinkNetworkQuality || 0, stats.downlinkNetworkQuality || 0);
      // 1 = excellent, 6 = down. Anything else maps to "unknown".
      if (q >= 1 && q <= 6) {
        setNetworkQuality(Math.max(0, 100 - (q - 1) * 20));
      } else {
        setNetworkQuality(-1);
      }
    });

    // The SDK fires this ~30s before token expiry. Renew silently.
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
    // speakerOn is read inside user-published — fine because we re-route via
    // remoteAudioRef on toggle. Keep deps minimal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jwt]);

  const createMicTrack = useCallback(async () => {
    try {
      const audioTrack = await AgoraRTC.createMicrophoneAudioTrack({
        encoderConfig: "speech_standard",
        AEC: true,
        ANS: true,
        AGC: true,
      });

      // Volume-level event for the local "is the mic picking me up?" UI.
      // We don't surface this back today but the track exposes it for free.

      localAudioRef.current = audioTrack;
      return audioTrack;
    } catch (err) {
      if (err?.name === "AgoraRTCException" && err.code === "PERMISSION_DENIED") {
        throw new Error("Microphone permission denied — cannot start the call");
      }
      if (err?.name === "AgoraRTCException" && err.code === "DEVICE_NOT_FOUND") {
        throw new Error("No microphone found on this device");
      }
      throw err;
    }
  }, []);

  const leaveCall = useCallback(async () => {
    const audio = localAudioRef.current;
    try {
      if (audio) {
        audio.stop();
        audio.close();
      }
    } catch {
      // best-effort
    }
    localAudioRef.current = null;

    const client = clientRef.current;
    if (client) {
      try {
        await client.leave();
      } catch {
        // ignore — leave() throws if not joined
      }
    }
    setRemoteJoined(false);
    setRemoteSpeaking(false);
    setMuted(false);
    setSpeakerOn(true);
    setNetworkQuality(-1);
    remoteAudioRef.current = null;
    remoteUidRef.current = null;
    currentCallIdRef.current = null;
  }, []);

  const joinCall = useCallback(
    async (callId) => {
      if (!APP_ID) {
        setError("VITE_AGORA_APP_ID is not configured");
        return;
      }
      if (!jwt) {
        setError("Not authenticated");
        return;
      }
      // Mic access (getUserMedia) requires a secure context. On phones this is
      // the usual reason calls "don't work": the app was opened over plain
      // http (e.g. the LAN IP) instead of the https:// link.
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError(
          "Calls need a secure (HTTPS) connection. On your phone, open the app using the https:// link — not the http:// IP address."
        );
        return;
      }

      setError(null);
      currentCallIdRef.current = callId;

      try {
        const { data } = await callsApi.token(jwt, { callId });
        const { token, uid, channelName } = data.data;

        const client = ensureClient();
        const audioTrack = await createMicTrack();

        await joinChannelWithProxyFallback(client, {
          appId: APP_ID,
          channelName,
          token,
          uid,
        });
        await client.publish([audioTrack]);
      } catch (err) {
        // OPERATION_ABORTED / "cancel token canceled" means this join was
        // superseded or torn down (e.g. hang-up during connect). It's benign —
        // don't surface it or tear down a possibly-newer join.
        const aborted =
          err?.code === "OPERATION_ABORTED" ||
          /cancel token canceled/i.test(err?.message || "");
        if (!aborted) {
          // Prefer the server's message (e.g. the 402 "insufficient balance"
          // from the token gate) over the generic axios "status code 402".
          setError(err.response?.data?.message || err.message || "Failed to join call");
          await leaveCall().catch(() => null);
        }
      }
    },
    [jwt, ensureClient, createMicTrack, leaveCall]
  );

  const toggleMute = useCallback(() => {
    const audio = localAudioRef.current;
    if (!audio) return;
    const next = !muted;
    audio.setEnabled(!next);
    setMuted(next);
  }, [muted]);

  // Stops/starts playback of the REMOTE track. Useful when the user wants
  // silence without hanging up.
  const toggleSpeaker = useCallback(() => {
    const remote = remoteAudioRef.current;
    if (!remote) {
      setSpeakerOn((v) => !v);
      return;
    }
    if (speakerOn) {
      remote.stop();
    } else {
      remote.play();
    }
    setSpeakerOn((v) => !v);
  }, [speakerOn]);

  // Unmount safety: never leak a mic or stay in a channel after the screen
  // closes.
  useEffect(() => () => { leaveCall(); }, [leaveCall]);

  return {
    joinCall,
    leaveCall,
    toggleMute,
    toggleSpeaker,
    connectionState,
    muted,
    speakerOn,
    remoteJoined,
    remoteSpeaking,
    networkQuality,
    error,
  };
};

export default useAgoraAudioCall;
