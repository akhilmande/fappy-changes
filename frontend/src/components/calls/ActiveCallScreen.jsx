import { useSelector } from "react-redux";
import AudioCallScreen from "./AudioCallScreen";
import VideoCallScreen from "./VideoCallScreen";

function ActiveCallScreen() {
  const activeCall = useSelector((state) => state.calls.activeCall);

  if (!activeCall) return null;

  // callType uses the backend enum values: "AUDIO_CALL" vs "PRIVATE_CALL"
  // (video). The audio screen uses the mic-only Agora hook; the video screen
  // requests the camera. Matching the wrong string here renders the video
  // screen for an audio call and wrongly turns on the camera.
  if (activeCall.callType === "AUDIO_CALL") return <AudioCallScreen />;
  return <VideoCallScreen />;
}

export default ActiveCallScreen;
