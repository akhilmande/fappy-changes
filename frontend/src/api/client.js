import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim() || "/api/v1";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    // ngrok can return an interstitial HTML warning page for browser-like
    // traffic; this header opts API calls into the raw tunnel response.
    "ngrok-skip-browser-warning": "true",
  },
});

const authHeaders = (token) => ({
  headers: { Authorization: `Bearer ${token}` },
});

// Global 401 handling. With long-lived tokens and no refresh flow, an expired
// or invalidated session would otherwise fail writes (e.g. profile update)
// SILENTLY — the symptom behind "profile won't update on the second screen".
// Instead, clear the dead session and bounce to login so the user re-auths
// cleanly. We skip the login/signup calls themselves (a bad-credentials 401
// must surface as a form error, not a redirect loop).
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const isAuthCall = url.includes("/auth/login") || url.includes("/auth/signup");

    if (status === 401 && !isAuthCall && localStorage.getItem("creator_platform_token")) {
      localStorage.removeItem("creator_platform_token");
      localStorage.removeItem("creator_platform_role");
      if (window.location.pathname !== "/login") {
        window.location.assign("/login?expired=1");
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  signup: (payload) => apiClient.post("/auth/signup", payload),
  login: (payload) => apiClient.post("/auth/login", payload),
  me: (token) => apiClient.get("/auth/me", authHeaders(token)),
  updateMe: (token, payload) => apiClient.patch("/auth/me", payload, authHeaders(token)),
};

export const creatorApi = {
  me: (token) => apiClient.get("/creator/me", authHeaders(token)),
  onboard: (token, payload) => apiClient.post("/creator/onboard", payload, authHeaders(token)),
  update: (token, payload) => apiClient.patch("/creator/me", payload, authHeaders(token)),
  // Public profile by userId — used by /creators/:userId page.
  publicProfile: (token, userId) =>
    apiClient.get(`/creator/${userId}`, authHeaders(token)),
  list: (params = {}) => apiClient.get("/creator/list", { params }),
  // Most-followed creators for the public landing page. No token — this is the
  // one creator endpoint logged-out visitors call.
  top: (params = {}) => apiClient.get("/creator/top", { params }),
};

export const viewerApi = {
  me: (token) => apiClient.get("/viewer/me", authHeaders(token)),
  onboard: (token, payload) => apiClient.post("/viewer/onboard", payload, authHeaders(token)),
  update: (token, payload) => apiClient.patch("/viewer/me", payload, authHeaders(token)),
};

// Calls API — covers 1:1 video calls, audio calls, and livestreams.
//   initiate: caller creates the call record (returns channelName + callId)
//   token:    fetch a freshly signed Agora RTC token (also used for renewal)
//   updateStatus: lifecycle (ACCEPTED/REJECTED/ENDED/CANCELLED/LIVE/...)
//   history:  paginated past calls for the current user
//   messages: paginated chat transcript for a specific call
export const callsApi = {
  initiate: (token, payload) => apiClient.post("/calls/initiate", payload, authHeaders(token)),
  token: (token, payload) => apiClient.post("/calls/token", payload, authHeaders(token)),
  updateStatus: (token, callId, status) =>
    apiClient.patch(`/calls/${callId}/status`, { status }, authHeaders(token)),
  history: (token, params = {}) =>
    apiClient.get("/calls/history", { ...authHeaders(token), params }),
  activeLivestream: (token, creatorUserId) =>
    apiClient.get(`/calls/livestream/${creatorUserId}/active`, authHeaders(token)),
  messages: (token, callId, params = {}) =>
    apiClient.get(`/calls/${callId}/messages`, { ...authHeaders(token), params }),
  sendMessage: (token, callId, payload) =>
    apiClient.post(`/calls/${callId}/messages`, payload, authHeaders(token)),
};

// DM / Conversation API — 1:1 persistent chat between viewer and creator.
export const chatApi = {
  getOrCreate: (token, creatorId) =>
    apiClient.post("/chat/conversations", { creatorId }, authHeaders(token)),
  listConversations: (token) =>
    apiClient.get("/chat/conversations", authHeaders(token)),
  listMessages: (token, conversationId, params = {}) =>
    apiClient.get(`/chat/conversations/${conversationId}/messages`, {
      ...authHeaders(token),
      params,
    }),
  sendMessage: (token, conversationId, payload) =>
    apiClient.post(`/chat/conversations/${conversationId}/messages`, payload, authHeaders(token)),
  markRead: (token, conversationId) =>
    apiClient.post(`/chat/conversations/${conversationId}/read`, {}, authHeaders(token)),
};

// Availability API — creator presence (online/in_call/streaming).
export const availabilityApi = {
  heartbeat: (token) => apiClient.post("/availability/heartbeat", {}, authHeaders(token)),
  goOffline: (token) => apiClient.post("/availability/offline", {}, authHeaders(token)),
  setStatus: (token, status) =>
    apiClient.patch("/availability/status", { status }, authHeaders(token)),
  status: (token, userId) =>
    apiClient.get(`/availability/status/${userId}`, authHeaders(token)),
  online: (token, params = {}) =>
    apiClient.get("/availability/online", { ...authHeaders(token), params }),
};

// Wallet API — prepaid points that fund 1:1 calls.
//   get:          current balance
//   topup:        stub top-up (adds points, no real payment yet)
//   transactions: paginated ledger
export const walletApi = {
  get: (token) => apiClient.get("/wallet", authHeaders(token)),
  topup: (token, amount) => apiClient.post("/wallet/topup", { amount }, authHeaders(token)),
  transactions: (token, params = {}) =>
    apiClient.get("/wallet/transactions", { ...authHeaders(token), params }),
};

// Gift API — the live-stream gift catalog. Sending a gift goes over the socket
// (stream:gift); this just fetches the options + prices to render the picker.
export const giftsApi = {
  catalog: (token) => apiClient.get("/gifts", authHeaders(token)),
};

// Payment API — automatic wallet top-up via the Jetpe gateway.
//   create: start an order, returns { paymentUrl, orderId, points, amount }.
//           Redirect the browser to paymentUrl to pay.
//   verify: after the gateway redirects back, confirm + credit by orderId.
//   status: lightweight local status lookup (no gateway round-trip).
export const paymentApi = {
  create: (token, { points, mobile }) =>
    apiClient.post("/payments/create", { points, mobile }, authHeaders(token)),
  verify: (token, orderId) =>
    apiClient.post("/payments/verify", { orderId }, authHeaders(token)),
  status: (token, orderId) =>
    apiClient.get(`/payments/status/${orderId}`, authHeaders(token)),
};

// Subscription API — per-creator subscriptions that unlock premium content & interactions.
export const subscriptionApi = {
  plans: (token) => apiClient.get("/subscription/plans", authHeaders(token)),
  me: (token, params = {}) =>
    apiClient.get("/subscription/me", { ...authHeaders(token), params }),
  statusForCreator: (token, creatorId) =>
    apiClient.get("/subscription/me", { ...authHeaders(token), params: { creatorId } }),
  mine: (token) => apiClient.get("/subscription/mine", authHeaders(token)),
  subscribe: (token, { creatorId, planKey, mobile }) =>
    apiClient.post("/subscription/subscribe", { creatorId, planKey, mobile }, authHeaders(token)),
  cancel: (token, payload = {}) =>
    apiClient.post("/subscription/cancel", payload, authHeaders(token)),
};

// Posts API — creator feed posts. Each post is PUBLIC (everyone) or
// SUBSCRIBERS-only (media locked/blurred for non-subscribers, enforced
// server-side). `create` sends multipart/form-data with an optional "media"
// image plus caption + visibility.
// `like`/`unlike`/`share` all return the fresh engagement counters
// { id, likeCount, shareCount, likedByMe } so the UI can reconcile after an
// optimistic update; `share` additionally returns the canonical shareUrl.
export const postsApi = {
  feed: (token, params = {}) =>
    apiClient.get("/posts/feed", { ...authHeaders(token), params }),
  // Most-liked recent posts for the public landing page. No token — and the
  // server only ever returns PUBLIC posts here, never premium ones.
  top: (params = {}) => apiClient.get("/posts/top", { params }),
  get: (token, postId) => apiClient.get(`/posts/${postId}`, authHeaders(token)),
  // Tags in use, most-used first — the source for the feed's filter chips.
  tags: (token, params = {}) => apiClient.get("/posts/tags", { ...authHeaders(token), params }),
  setTags: (token, postId, tags) =>
    apiClient.patch(`/posts/${postId}/tags`, { tags }, authHeaders(token)),
  like: (token, postId) => apiClient.post(`/posts/${postId}/like`, {}, authHeaders(token)),
  unlike: (token, postId) => apiClient.delete(`/posts/${postId}/like`, authHeaders(token)),
  share: (token, postId, channel = "LINK") =>
    apiClient.post(`/posts/${postId}/share`, { channel }, authHeaders(token)),
  mine: (token, params = {}) =>
    apiClient.get("/posts/mine", { ...authHeaders(token), params }),
  byCreator: (token, creatorUserId, params = {}) =>
    apiClient.get(`/posts/creator/${creatorUserId}`, { ...authHeaders(token), params }),
  create: (token, { caption, visibility, tags, media, file }) => {
    const formData = new FormData();
    if (caption) formData.append("caption", caption);
    if (visibility) formData.append("visibility", visibility);
    // Multipart can't carry arrays cleanly — the API accepts a comma-separated
    // list and normalises it server-side.
    if (tags?.length) formData.append("tags", Array.isArray(tags) ? tags.join(",") : tags);
    const mediaFile = media || file;
    if (mediaFile) {
      formData.append("media", mediaFile);
      formData.append("file", mediaFile);
    }
    return apiClient.post("/posts", formData, {
      headers: { Authorization: `Bearer ${token}` },
    });
  },
  setVisibility: (token, postId, visibility) =>
    apiClient.patch(`/posts/${postId}/visibility`, { visibility }, authHeaders(token)),
  remove: (token, postId) => apiClient.delete(`/posts/${postId}`, authHeaders(token)),
  comments: (token, postId, params = {}) =>
    apiClient.get(`/posts/${postId}/comments`, { ...authHeaders(token), params }),
  addComment: (token, postId, text) =>
    apiClient.post(`/posts/${postId}/comments`, { text }, authHeaders(token)),
  deleteComment: (token, postId, commentId) =>
    apiClient.delete(`/posts/${postId}/comments/${commentId}`, authHeaders(token)),
};

// Follow API — the free viewer→creator relationship. Following is NOT the paid
// subscription: it never unlocks premium media, it only powers the Following
// feed, the follower counts, and creator-side "new follower" pings.
// `follow`/`unfollow` are idempotent and both return the fresh state
// { creatorUserId, followerCount, following } so the UI can reconcile after an
// optimistic toggle.
export const followApi = {
  follow: (token, creatorUserId) =>
    apiClient.post(`/follows/${creatorUserId}`, {}, authHeaders(token)),
  unfollow: (token, creatorUserId) =>
    apiClient.delete(`/follows/${creatorUserId}`, authHeaders(token)),
  status: (token, creatorUserId) =>
    apiClient.get(`/follows/status/${creatorUserId}`, authHeaders(token)),
  // Creators I follow, with profile + online flag (feeds the Following page).
  following: (token, params = {}) =>
    apiClient.get("/follows/following", { ...authHeaders(token), params }),
  // Just the ids — cheap enough to load once so every Follow button in a list
  // renders in the right state without a request per card.
  followingIds: (token) => apiClient.get("/follows/ids", authHeaders(token)),
  // The signed-in creator's own followers.
  myFollowers: (token, params = {}) =>
    apiClient.get("/follows/followers", { ...authHeaders(token), params }),
  counts: (token, userId) => apiClient.get(`/follows/counts/${userId}`, authHeaders(token)),
};

// Admin API — every endpoint requires an ADMIN session (enforced server-side).
export const adminApi = {
  metrics: (token) => apiClient.get("/admin/metrics", authHeaders(token)),
  // Users
  listUsers: (token, params = {}) =>
    apiClient.get("/admin/users", { ...authHeaders(token), params }),
  userDetail: (token, userId) => apiClient.get(`/admin/users/${userId}`, authHeaders(token)),
  setUserStatus: (token, userId, payload) =>
    apiClient.patch(`/admin/users/${userId}/status`, payload, authHeaders(token)),
  // Creators
  listCreators: (token, params = {}) =>
    apiClient.get("/admin/creators", { ...authHeaders(token), params }),
  updateCreator: (token, creatorProfileId, payload) =>
    apiClient.patch(`/admin/creators/${creatorProfileId}`, payload, authHeaders(token)),
  // Calls
  listCalls: (token, params = {}) =>
    apiClient.get("/admin/calls", { ...authHeaders(token), params }),
  callDetail: (token, callId) => apiClient.get(`/admin/calls/${callId}`, authHeaders(token)),
  // Payments & wallets
  listOrders: (token, params = {}) =>
    apiClient.get("/admin/payments/orders", { ...authHeaders(token), params }),
  listTransactions: (token, params = {}) =>
    apiClient.get("/admin/payments/transactions", { ...authHeaders(token), params }),
  adjustWallet: (token, userId, payload) =>
    apiClient.post(`/admin/wallets/${userId}/adjust`, payload, authHeaders(token)),
  // Payouts
  listPayouts: (token, params = {}) =>
    apiClient.get("/admin/payouts", { ...authHeaders(token), params }),
  creatorEarnings: (token, params = {}) =>
    apiClient.get("/admin/payouts/earnings", { ...authHeaders(token), params }),
  createPayout: (token, payload) =>
    apiClient.post("/admin/payouts", payload, authHeaders(token)),
  settlePayout: (token, payoutId, payload) =>
    apiClient.patch(`/admin/payouts/${payoutId}`, payload, authHeaders(token)),
  // Moderation
  listReports: (token, params = {}) =>
    apiClient.get("/admin/reports", { ...authHeaders(token), params }),
  resolveReport: (token, reportId, payload) =>
    apiClient.patch(`/admin/reports/${reportId}`, payload, authHeaders(token)),
  deleteMessage: (token, messageType, messageId, reason) =>
    apiClient.delete(`/admin/messages/${messageType}/${messageId}`, {
      ...authHeaders(token),
      data: { reason },
    }),
  // Audit log
  listAuditLogs: (token, params = {}) =>
    apiClient.get("/admin/audit-logs", { ...authHeaders(token), params }),
  // Platform settings — free preview length, free call time, platform fee.
  getSettings: (token) => apiClient.get("/admin/settings", authHeaders(token)),
  updateSettings: (token, patch) => apiClient.patch("/admin/settings", patch, authHeaders(token)),
};

// Public platform settings — the values the UI must quote to users ("30-second
// free preview", "first minute free"). No token; the platform fee is not
// included here by design.
export const settingsApi = {
  get: () => apiClient.get("/settings"),
};

export const usersApi = {
  uploadAvatar: (token, file) => {
    const formData = new FormData();
    formData.append("avatar", file);
    return apiClient.patch("/users/me/avatar", formData, {
      headers: { Authorization: `Bearer ${token}` },
    });
  },
};

export default apiClient;
