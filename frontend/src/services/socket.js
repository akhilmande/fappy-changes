import { io } from "socket.io-client";

// Singleton socket. We keep ONE connection per browser tab and reuse it
// across hooks/components — re-creating the socket on every mount would
// thrash the registry on the server and lose call invites mid-transit.
//
// Lifecycle:
//   connect(token) — call once after login (or after a fresh page load with
//                    a stored token). Idempotent: re-calling with the same
//                    token is a no-op.
//   disconnect()   — on logout. Drops the socket and clears handlers.
//
// Auth: the JWT travels in `auth.token` on the handshake; the server's
// io.use middleware verifies it and rejects bad tokens.

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL?.trim() || "/";

let socket = null;
let currentToken = null;
// Last handshake failure, kept so a failed emit can say WHY the socket is down
// ("xhr poll error", "invalid_token", …) instead of a bare "not connected".
let lastConnectError = null;

// Subscribers notified whenever the socket INSTANCE is replaced. Hooks that
// attach listeners must rebind, otherwise they stay bound to a dead socket and
// silently stop receiving call signaling.
const instanceListeners = new Set();
const notifyInstanceChanged = () => {
  instanceListeners.forEach((fn) => {
    try {
      fn(socket);
    } catch {
      /* a bad subscriber must not break the others */
    }
  });
};

export const onSocketInstanceChange = (fn) => {
  instanceListeners.add(fn);
  return () => instanceListeners.delete(fn);
};

// Attaches `handler` to `event` on the active socket and automatically rebinds
// whenever connectSocket/disconnectSocket replaces the singleton instance.
// Needed because views can mount before fetchCurrentUser() resolves and creates
// the socket, so a one-shot getSocket() check on mount would see null.
export const subscribeSocketEvent = (event, handler) => {
  let bound = null;
  const bind = (instance) => {
    if (bound === instance) return;
    bound?.off(event, handler);
    bound = instance;
    bound?.on(event, handler);
  };

  bind(socket);
  const stopWatching = onSocketInstanceChange(bind);
  return () => {
    stopWatching();
    bind(null);
  };
};

export const getSocket = () => socket;

export const connectSocket = (token) => {
  if (!token) return null;

  // Same token? Reuse the existing socket — even while it is still handshaking
  // or reconnecting. Only a socket for a DIFFERENT token is worth replacing.
  // (This used to require `socket.connected`, so any second call during the
  // handshake threw the live socket away, restarted it, and orphaned every
  // listener already attached to the old instance.)
  if (socket && currentToken === token) return socket;

  // Different token (e.g., user re-logged in) — drop the old socket cleanly.
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  currentToken = token;
  lastConnectError = null;
  socket = io(SOCKET_URL, {
    auth: { token },
    // ngrok's free tier serves an HTML interstitial to browser-like requests;
    // the polling handshake needs this header to get the raw tunnel response
    // (the API client sets the same header). Without it, a fresh phone can fail
    // to establish the socket and never receives call signaling.
    extraHeaders: { "ngrok-skip-browser-warning": "true" },
    // Try websocket first to avoid long-poll latency on the call:invite hot
    // path. tryAllTransports is REQUIRED for the polling fallback: engine.io
    // defaults it to false, meaning a failed first transport aborts the whole
    // connection instead of trying the next one. Without it, any network that
    // blocks the websocket upgrade (some mobile carriers, corporate proxies)
    // leaves the socket permanently down and every call fails to signal.
    transports: ["websocket", "polling"],
    tryAllTransports: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () => {
    lastConnectError = null;
  });
  socket.on("connect_error", (err) => {
    lastConnectError = err?.message || "connect_error";
  });

  if (import.meta.env.DEV) {
    socket.on("connect", () => console.log("[socket] connected", socket.id));
    socket.on("disconnect", (reason) => console.log("[socket] disconnected:", reason));
    socket.on("connect_error", (err) => console.error("[socket] connect_error:", err.message));
    socket.io.on("reconnect", (n) => console.log("[socket] reconnected after", n, "attempts"));
  }

  notifyInstanceChanged();
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    currentToken = null;
    lastConnectError = null;
    notifyInstanceChanged();
  }
};

// Resolves true once `instance` is connected, or false if `budgetMs` elapses
// first. A socket that is merely reconnecting is NOT a failure — it's about to
// come back, usually within a second.
const waitForConnect = (instance, budgetMs) =>
  new Promise((resolve) => {
    if (instance.connected) {
      resolve(true);
      return;
    }
    const finish = (ok) => {
      clearTimeout(timer);
      instance.off("connect", onConnect);
      resolve(ok);
    };
    const onConnect = () => finish(true);
    const timer = setTimeout(() => finish(false), budgetMs);
    instance.on("connect", onConnect);
  });

// Promisified emit-with-ack. socket.io supports ack callbacks natively, but
// async/await reads better at the call site for our request/response flows
// (call:invite -> ok/reason).
//
// `timeoutMs` is the TOTAL budget: waiting for the socket to come up plus
// waiting for the server's ack. A socket that dropped while the tab was
// backgrounded (very common on phones — the browser throttles timers, the
// server's ping times out, and socket.io reconnects on resume) used to make
// this reject instantly with "socket_not_connected" the moment the user tapped
// Call. We now give the reconnect a chance to land inside the same budget;
// socket.io buffers the emit and flushes it as soon as the socket is back.
export const emitWithAck = async (event, payload, timeoutMs = 5000) => {
  const instance = socket;
  if (!instance) {
    throw new Error("socket_not_connected");
  }

  const deadline = Date.now() + timeoutMs;

  if (!instance.connected) {
    const connected = await waitForConnect(instance, timeoutMs);
    // `socket !== instance` means a re-login swapped the socket underneath us.
    if (!connected || socket !== instance) {
      throw new Error(
        lastConnectError ? `socket_not_connected (${lastConnectError})` : "socket_not_connected"
      );
    }
  }

  // Whatever is left of the budget goes to the server's ack. Keep a floor so a
  // slow reconnect doesn't leave the ack no time at all to arrive.
  const ackTimeout = Math.max(2000, deadline - Date.now());

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("ack_timeout"));
    }, ackTimeout);

    instance.emit(event, payload, (ack) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ack && ack.ok === false) reject(new Error(ack.reason || "rejected"));
      else resolve(ack || { ok: true });
    });
  });
};
