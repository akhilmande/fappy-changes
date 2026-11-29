

import pkg from "agora-token";
import agoraConfig from "../config/agora.config.js";

const { RtcTokenBuilder, RtcRole, RtmTokenBuilder } = pkg;



// `expireSeconds` overrides the configured lifetime. That override is what
// enforces the free livestream preview: a non-subscriber gets a token that
// simply stops working after N seconds, so the cut-off is imposed by Agora
// itself rather than by client code the viewer could tamper with.
export const generateRtcToken = ({ channelName, uid, role = "publisher", expireSeconds }) => {
  const { appId, appCertificate } = agoraConfig;
  const ttl =
    Number.isFinite(Number(expireSeconds)) && Number(expireSeconds) > 0
      ? Math.floor(Number(expireSeconds))
      : agoraConfig.tokenExpireSeconds;

  const rtcRole = role === "publisher" ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
  // agora-token v2: the last two args are DURATIONS in seconds-from-now
  // (tokenExpire, privilegeExpire), NOT absolute timestamps. Passing an
  // absolute unix ts here yields a token "valid" until ~2082 and permanently
  // disables the SDK's token-privilege-will-expire renewal. Pass the duration.
  const token = RtcTokenBuilder.buildTokenWithUid(
    appId,
    appCertificate,
    channelName,
    Number(uid),
    rtcRole,
    ttl,
    ttl
  );

  // expiresAt is the absolute unix expiry, returned to clients for display /
  // pre-emptive refresh scheduling. Derived here, not passed to the builder.
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  return { token, expiresAt };
};

export const generateRtmToken = ({ uid }) => {
  const { appId, appCertificate, tokenExpireSeconds } = agoraConfig;

  // Same v2 contract as RTC: buildToken's `expire` is a duration in seconds.
  const token = RtmTokenBuilder.buildToken(
    appId,
    appCertificate,
    String(uid),
    tokenExpireSeconds
  );

  const expiresAt = Math.floor(Date.now() / 1000) + tokenExpireSeconds;
  return { token, expiresAt };
};
 