// App-wide guard for the #1 "calls stuck on Connecting…" cause: opening the app
// over an insecure origin (e.g. http://<LAN-IP>:3000) instead of HTTPS.
//
// Browsers only enable WebRTC + getUserMedia in a "secure context" (HTTPS or
// localhost). On an insecure origin, audio/video/livestream can NEVER connect —
// it just spins forever. Rather than let that surface as a confusing per-call
// failure, we show one unmissable banner everywhere so the cause is obvious.
//
// localhost is a secure context, so this never shows during normal desktop dev.

function InsecureContextBanner() {
  // window.isSecureContext is the exact signal browsers use to gate WebRTC.
  if (typeof window === "undefined" || window.isSecureContext) return null;

  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        background: "#b42318",
        color: "#fff",
        padding: "10px 16px",
        fontSize: 14,
        lineHeight: 1.4,
        textAlign: "center",
        boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
      }}
    >
      <strong>Calls &amp; live streams won’t work here.</strong> You opened the app
      over an insecure connection (<code>{window.location.protocol}//{window.location.host}</code>).
      Open it using the <strong>https:// link</strong> instead — on a phone, never the
      <code> http://</code> IP address.
    </div>
  );
}

export default InsecureContextBanner;
