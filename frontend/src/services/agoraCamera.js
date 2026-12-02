import AgoraRTC from "agora-rtc-sdk-ng";

/**
 * Shared front/back camera switcher for Agora video tracks.
 * Tries setDevice() first, then falls back to recreating & republishing the
 * track with a facingMode constraint when mobile WebViews block setDevice().
 */
export async function flipAgoraVideoTrack({
  client,
  videoTrack,
  containerEl,
  currentCameraId,
  nextFacing,
  encoderConfig = "480p_1",
}) {
  const cameras = await AgoraRTC.getCameras().catch(() => []);
  const activeId =
    videoTrack.getMediaStreamTrack?.()?.getSettings?.()?.deviceId || currentCameraId;

  const labelPattern =
    nextFacing === "environment" ? /back|rear|environment/i : /front|user|face/i;

  let target = cameras.find(
    (cam) => cam.deviceId !== activeId && labelPattern.test(cam.label || "")
  );

  if (!target && cameras.length > 1) {
    const currentIdx = cameras.findIndex((cam) => cam.deviceId === activeId);
    target = cameras[(currentIdx + 1) % cameras.length];
  }

  if (target && typeof videoTrack.setDevice === "function") {
    try {
      await videoTrack.setDevice(target.deviceId);
      return {
        videoTrack,
        cameraId: target.deviceId,
        facing: nextFacing,
      };
    } catch {
      // Fall through to facingMode track replacement.
    }
  }

  const newVideo = await AgoraRTC.createCameraVideoTrack({
    encoderConfig,
    facingMode: nextFacing,
  });

  if (client) {
    await client.unpublish(videoTrack).catch(() => null);
  }
  videoTrack.stop();
  videoTrack.close();

  if (containerEl) {
    newVideo.play(containerEl);
  }
  if (client) {
    await client.publish(newVideo);
  }

  const settings = newVideo.getMediaStreamTrack?.()?.getSettings?.();
  return {
    videoTrack: newVideo,
    cameraId: settings?.deviceId || null,
    facing: nextFacing,
  };
}
