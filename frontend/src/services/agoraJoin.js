// Shared Agora channel-join helper with Cloud Proxy fallback.
//
// WHY THIS EXISTS:
// ngrok only tunnels our REST API + Socket.IO signaling. The actual call/stream
// media is a DIRECT connection from the device to Agora's SD-RTN edge servers
// (UDP 4000-10000, with a TCP/443 fallback). Many mobile/cellular and
// locked-down Wi-Fi networks block that UDP range outright — on those networks
// the very first client.join() never completes and the UI sits on "Connecting…"
// until our watchdog fires. Desktop on home Wi-Fi (open UDP) works, which is
// exactly the "works on desktop, hangs on phone" symptom.
//
// Agora Cloud Proxy relays media over TCP/TLS 443, which those firewalls allow.
// startProxyServer(5) forces the TCP/443 path (mode 3 still uses UDP to the
// proxy, so it does NOT help a UDP-blocking firewall — we want 5 here).
//
// Strategy: try a DIRECT join first (lowest latency for the common case) and
// only fall back to the proxy if the direct attempt stalls — so desktop/home
// Wi-Fi never pays the proxy cost. Set VITE_AGORA_FORCE_PROXY=true to skip the
// direct attempt entirely (useful when you already know the test device is on a
// restrictive network).

const DEFAULT_JOIN_TIMEOUT_MS = 15000;

// Agora Cloud Proxy mode: 5 = force media over TCP/TLS port 443.
const PROXY_MODE_FORCE_TCP = 5;

const FORCE_PROXY = import.meta.env.VITE_AGORA_FORCE_PROXY === "true";

const withTimeout = (promise, ms, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);

const startProxyQuietly = (client) => {
  try {
    client.startProxyServer(PROXY_MODE_FORCE_TCP);
  } catch {
    // Already started, or unsupported in this SDK build — ignore and let the
    // join attempt proceed/fail on its own.
  }
};

// Returns { usedProxy } so callers can log/telemetry the path taken if they want.
// `client.setClientRole(...)` (live mode) must already be set before calling.
export const joinChannelWithProxyFallback = async (
  client,
  { appId, channelName, token, uid },
  { timeoutMs = DEFAULT_JOIN_TIMEOUT_MS, timeoutMessage } = {}
) => {
  const msg =
    timeoutMessage ||
    "Couldn't connect to the call servers (timed out). Check your network/VPN, and that the backend's AGORA_APP_CERTIFICATE matches the Agora project.";

  // Dev-only breadcrumbs. On a phone you can read these via remote debugging
  // (chrome://inspect for Android Chrome, Safari Web Inspector for iPhone) to
  // confirm which path connected — or see the exact Agora error code if it
  // still fails.
  const log = (...args) => {
    if (import.meta.env.DEV) console.log("[agora-join]", ...args);
  };

  if (FORCE_PROXY) {
    log("forcing Cloud Proxy (VITE_AGORA_FORCE_PROXY=true)", { channelName });
    startProxyQuietly(client);
    await withTimeout(client.join(appId, channelName, token, uid), timeoutMs, msg);
    log("joined via proxy (forced)");
    return { usedProxy: true };
  }

  try {
    log("attempting direct join", { channelName });
    await withTimeout(client.join(appId, channelName, token, uid), timeoutMs, msg);
    log("joined directly (no proxy)");
    return { usedProxy: false };
  } catch (err) {
    // A deliberate teardown (hang-up / leave during connect) aborts the join —
    // don't retry that, just propagate so the caller's cleanup runs.
    if (
      err?.code === "OPERATION_ABORTED" ||
      /cancel token canceled/i.test(err?.message || "")
    ) {
      throw err;
    }

    log("direct join failed — falling back to Cloud Proxy", {
      code: err?.code,
      message: err?.message,
    });

    // Our timeout may have fired while the SDK's join() is still pending; a
    // second join() on a CONNECTING client throws "already in connecting
    // state". leave() cancels the in-flight attempt and resets to DISCONNECTED
    // so the proxied retry can start clean.
    try {
      await client.leave();
    } catch {
      // not joined / already left — fine
    }

    startProxyQuietly(client);
    await withTimeout(client.join(appId, channelName, token, uid), timeoutMs, msg);
    log("joined via proxy (fallback)");
    return { usedProxy: true };
  }
};
