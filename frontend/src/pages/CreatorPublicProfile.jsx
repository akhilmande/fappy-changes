import { useCallback, useEffect, useState, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  creatorApi,
  callsApi,
  availabilityApi,
  chatApi,
  postsApi,
  settingsApi,
} from "../api/client";
import { emitWithAck } from "../services/socket";
import callErrorMessage from "../features/calls/callErrorMessage";
import {
  outgoingCallStarted,
  outgoingCallCleared,
  callsErrorSet,
} from "../features/calls/callsSlice";
import { conversationUpserted } from "../features/chat/chatSlice";
import { toastShown } from "../features/ui/toastSlice";
import FollowButton from "../components/FollowButton";
import LiveStreamPlayer from "../components/calls/LiveStreamPlayer";
import PostCard from "../components/posts/PostCard";
import CreatorSubscriptionModal from "../components/subscription/CreatorSubscriptionModal";
import PrivateCallSelectionModal from "../components/calls/PrivateCallSelectionModal";
import { subscriptionApi } from "../api/client";
import {
  FiArrowLeft,
  FiShare2,
  FiCheck,
  FiPhone,
  FiVideo,
  FiMessageSquare,
  FiImage,
  FiRadio,
  FiInfo,
  FiGrid,
  FiHome,
  FiStar,
} from "react-icons/fi";
import { IoLockClosed } from "react-icons/io5";

// Default fallback banner for creator profiles
const DEFAULT_COVER =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80";

function CreatorPublicProfile() {
  const { userId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, token } = useSelector((state) => state.auth);
  const outgoingCall = useSelector((state) => state.calls.outgoingCall);
  const balance = useSelector((state) => state.wallet.balance);
  const [callModal, setCallModal] = useState({ open: false, type: "PRIVATE_CALL" });
  const [creatorSub, setCreatorSub] = useState(null);
  const isSubscribed = Boolean(creatorSub?.isActive);
  const [showSubModal, setShowSubModal] = useState(false);

  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Posts state
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("home"); // 'home' | 'posts' | 'media' | 'about'

  const [liveCallId, setLiveCallId] = useState(null);
  const [isWatching, setIsWatching] = useState(false);

  // Live follower count
  const followerCount = useSelector(
    (state) =>
      state.follow.followerCounts[userId] ?? profile?.followerCount ?? 0
  );

  // Platform promo / settings
  const [, setPromo] = useState(null);
  useEffect(() => {
    let cancelled = false;
    settingsApi
      .get()
      .then(({ data }) => {
        if (!cancelled) setPromo(data.data || null);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch fan's subscription status for this specific creator
  useEffect(() => {
    if (!token || !userId) return;
    let cancelled = false;
    subscriptionApi
      .statusForCreator(token, userId)
      .then(({ data }) => {
        if (!cancelled && data?.data) {
          setCreatorSub(data.data);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [token, userId]);

  const resolveActiveLivestream = useCallback(async () => {
    if (!token || !userId) return;
    try {
      const { data } = await callsApi.activeLivestream(token, userId);
      setLiveCallId(data?.data?.id || null);
    } catch {
      setLiveCallId(null);
    }
  }, [token, userId]);

  const refreshStatus = useCallback(async () => {
    if (!token || !userId) return;
    try {
      const { data } = await availabilityApi.status(token, userId);
      const nextStatus = data.data;
      setStatus(nextStatus);
      if (nextStatus?.status === "streaming") {
        await resolveActiveLivestream();
      } else {
        setLiveCallId(null);
      }
    } catch {
      setStatus({ isOnline: false, status: "offline" });
      setLiveCallId(null);
    }
  }, [token, userId, resolveActiveLivestream]);

  // Load creator profile and status
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [profileRes, statusRes] = await Promise.all([
          creatorApi.publicProfile(token, userId),
          availabilityApi.status(token, userId),
        ]);
        if (cancelled) return;
        setProfile(profileRes.data?.data || null);
        const nextStatus = statusRes.data?.data || null;
        setStatus(nextStatus);
        if (nextStatus?.status === "streaming") {
          await resolveActiveLivestream();
        } else {
          setLiveCallId(null);
        }
      } catch (apiError) {
        if (!cancelled) {
          setError(
            apiError.response?.data?.message || "Could not load creator profile."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [token, userId, resolveActiveLivestream]);

  // Load creator posts
  useEffect(() => {
    let cancelled = false;
    const fetchPosts = async () => {
      if (!token || !userId) return;
      setPostsLoading(true);
      try {
        const { data } = await postsApi.byCreator(token, userId, { limit: 50 });
        if (!cancelled) {
          setPosts(data.data?.posts || []);
        }
      } catch {
        if (!cancelled) setPosts([]);
      } finally {
        if (!cancelled) setPostsLoading(false);
      }
    };
    fetchPosts();
    return () => {
      cancelled = true;
    };
  }, [token, userId]);

  // React to live stream broadcasts
  useEffect(() => {
    const onStarted = (e) => {
      if (e.detail?.hostUserId === userId) {
        setStatus((prev) => ({
          ...(prev || {}),
          status: "streaming",
          isOnline: true,
        }));
        setLiveCallId(e.detail.callId);
      }
    };
    const onEnded = (e) => {
      if (e.detail?.hostUserId === userId) {
        setLiveCallId(null);
        refreshStatus();
      }
    };
    window.addEventListener("stream:started", onStarted);
    window.addEventListener("stream:ended", onEnded);
    return () => {
      window.removeEventListener("stream:started", onStarted);
      window.removeEventListener("stream:ended", onEnded);
    };
  }, [userId, refreshStatus]);

  // Call handling
  const handleStartCall = async (callType = "PRIVATE_CALL") => {
    if (!profile) return;
    setError("");
    try {
      const { data } = await callsApi.initiate(token, {
        callType,
        calleeUserId: userId,
      });
      const call = data.data;

      dispatch(
        outgoingCallStarted({
          callId: call.id,
          channelName: call.channelName,
          calleeUserId: userId,
          calleeName: profile.user?.name,
          callType,
          status: "calling",
        })
      );

      try {
        await emitWithAck("call:invite", {
          callId: call.id,
          calleeUserId: userId,
          callerName: user?.name || "A viewer",
          callType,
        });
      } catch (err) {
        await callsApi.updateStatus(token, call.id, "MISSED").catch(() => null);
        dispatch(outgoingCallCleared());
        dispatch(
          callsErrorSet(callErrorMessage(err, "Could not reach creator"))
        );
      }
    } catch (apiError) {
      dispatch(
        callsErrorSet(apiError.response?.data?.message || "Failed to start call")
      );
    }
  };

  const handleCancelCall = async () => {
    if (!outgoingCall) return;
    try {
      await emitWithAck("call:cancelled", { callId: outgoingCall.callId });
    } catch {
      await callsApi
        .updateStatus(token, outgoingCall.callId, "CANCELLED")
        .catch(() => null);
    }
    dispatch(outgoingCallCleared());
  };

  const handleOpenChat = async () => {
    try {
      const { data } = await chatApi.getOrCreate(token, userId);
      const conv = data.data;
      dispatch(conversationUpserted(conv));
      navigate(`/messages/${conv.id}`);
    } catch {
      setError("Could not open chat. Please try again.");
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = `${profile?.user?.name || "Creator"} on Fappy`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: profile?.bio || title, url });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      dispatch(
        toastShown({ type: "success", message: "Profile link copied to clipboard!" })
      );
    }
  };

  const patchPost = useCallback((postId, patch) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, ...patch } : p))
    );
  }, []);

  const removePost = useCallback((postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }, []);

  const mediaPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.mediaUrl ||
          p.videoUrl ||
          p.locked ||
          p.mediaType === "IMAGE" ||
          p.mediaType === "VIDEO"
      ),
    [posts]
  );

  // Featured post: most relevant post with media, or first post
  const featuredPost = useMemo(() => {
    if (!posts || posts.length === 0) return null;
    return posts.find((p) => p.mediaUrl || p.videoUrl) || posts[0];
  }, [posts]);

  // Remaining posts when displaying Featured on Home
  const nonFeaturedPosts = useMemo(() => {
    if (!featuredPost) return posts;
    return posts.filter((p) => p.id !== featuredPost.id);
  }, [posts, featuredPost]);

  // Loading skeleton state
  if (loading) {
    return (
      <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div className="flex flex-col lg:flex-row items-start gap-8">
          {/* Main content skeleton */}
          <div className="w-full lg:w-[720px] lg:max-w-[740px] flex-1 space-y-6 min-w-0">
            <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] overflow-hidden shadow-xs">
              <div className="w-full aspect-[21/9] sm:aspect-[3/1] max-h-72 bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              <div className="px-5 sm:px-6 pb-6 pt-0">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-12 sm:-mt-16 mb-4 gap-4">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-zinc-300 dark:bg-zinc-700 border-4 border-[var(--surface-card)] animate-pulse" />
                  <div className="flex gap-2">
                    <div className="w-24 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                    <div className="w-20 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-48 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse mb-2" />
                <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse mb-4" />
                <div className="h-4 w-full max-w-md bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse mb-5" />
                <div className="flex gap-6 pt-4 border-t border-[var(--border-main)]">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-5 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse"
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-80 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse"
                />
              ))}
            </div>
          </div>
          {/* Sidebar skeleton */}
          <div className="w-full lg:w-[320px] shrink-0 space-y-5 hidden lg:block">
            <div className="h-64 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse" />
            <div className="h-64 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto my-14 p-6 rounded-2xl border border-red-500/30 bg-[var(--surface-card)] text-center shadow-xs">
        <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">
          Unable to Load Creator
        </h2>
        <p className="text-sm text-red-500 mb-4">{error}</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white transition cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md mx-auto my-14 p-6 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] text-center shadow-xs">
        <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">
          Creator Not Found
        </h2>
        <Link
          to="/fan"
          className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white no-underline inline-block mt-3 transition"
        >
          Browse Creators
        </Link>
      </div>
    );
  }

  const creatorName = profile.user?.name || "Creator";
  const creatorHandle = `@${creatorName.toLowerCase().replace(/\s+/g, "")}`;
  const isOnline =
    status?.isOnline || (status?.status && status?.status !== "offline");
  const isStreaming = status?.status === "streaming";
  const canCall =
    user?.role === "fan" &&
    isOnline &&
    status?.status === "online" &&
    !outgoingCall;

  return (
    <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      {/* Top Back Navigation */}
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
          aria-label="Go back"
        >
          <FiArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      {/* Live Stream Overlay Player if watching broadcast */}
      {isWatching && liveCallId && (
        <div className="mb-6 rounded-2xl overflow-hidden border border-red-500/30 shadow-xl">
          <LiveStreamPlayer
            callId={liveCallId}
            creatorName={creatorName}
            onLeave={() => setIsWatching(false)}
          />
        </div>
      )}

      {/* Desktop 2-Column Balanced Layout (Main: 680-760px, Sidebar: 300-340px) */}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        {/* MAIN CONTENT COLUMN */}
        <div className="w-full lg:w-[720px] lg:max-w-[740px] flex-1 space-y-6 min-w-0">
          {/* 1. PREMIUM PROFILE HERO */}
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] overflow-hidden shadow-xs">
            {/* Large Cover Image with Consistent Aspect Ratio */}
            <div className="relative w-full aspect-[21/9] sm:aspect-[3/1] max-h-72 bg-gradient-to-r from-purple-100 via-indigo-50 to-purple-50 dark:from-zinc-800 dark:via-zinc-850 dark:to-zinc-900 overflow-hidden">
              <img
                src={profile.coverImage || DEFAULT_COVER}
                alt={`${creatorName} cover`}
                className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.01]"
                onError={(e) => {
                  e.target.src = DEFAULT_COVER;
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
            </div>

            {/* Profile Info Area */}
            <div className="px-5 sm:px-6 pb-6 pt-0 relative">
              {/* Profile Avatar & Primary Actions */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-12 sm:-mt-16 mb-4 gap-4">
                {/* Profile Avatar cleanly overlapping cover */}
                <div className="relative inline-block self-start">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden p-1 bg-[var(--surface-card)] shadow-lg ring-2 ring-[var(--border-main)]">
                    <img
                      src={
                        profile.profilePicture ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          creatorName
                        )}&background=8d5bff&color=fff&size=160`
                      }
                      alt={creatorName}
                      className="w-full h-full object-cover rounded-full"
                      onError={(e) => {
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          creatorName
                        )}&background=8d5bff&color=fff`;
                      }}
                    />
                  </div>
                  {/* Status Indicator Dot */}
                  <span
                    className={`absolute bottom-1 right-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full border-3 border-[var(--surface-card)] ${
                      isStreaming
                        ? "bg-red-500 animate-pulse"
                        : isOnline
                        ? "bg-emerald-500"
                        : "bg-zinc-400"
                    }`}
                    title={
                      isStreaming
                        ? "Streaming Live"
                        : isOnline
                        ? "Online"
                        : "Offline"
                    }
                  />
                </div>

                {/* Primary Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Follow / Following */}
                  <FollowButton
                    creatorUserId={userId}
                    initialFollowing={profile.following}
                    followerCount={profile.followerCount}
                    size="md"
                  />

                  {/* Subscribe / VIP Membership CTA */}
                  {user?.role === "fan" && user?.id !== userId && (
                    <button
                      type="button"
                      onClick={() => setShowSubModal(true)}
                      className={`inline-flex items-center justify-center px-4 py-2 rounded-full font-semibold text-xs sm:text-sm transition shadow-xs cursor-pointer active:scale-[0.98] ${
                        isSubscribed
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                          : "bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/20 hover:shadow"
                      }`}
                    >
                      {isSubscribed ? "VIP Active" : "Subscribe"}
                    </button>
                  )}

                  {/* Secondary: Message */}
                  {user?.role === "fan" && user?.id !== userId && (
                    <button
                      type="button"
                      onClick={handleOpenChat}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border-main)] bg-[var(--surface-card)] hover:bg-[var(--surface-soft)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-2xs"
                    >
                      <FiMessageSquare className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>Message</span>
                    </button>
                  )}

                  {/* Secondary: Share */}
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border-main)] bg-[var(--surface-card)] hover:bg-[var(--surface-soft)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-2xs"
                    title="Share Profile"
                  >
                    <FiShare2 className="w-4 h-4 text-[var(--muted-text)]" />
                    <span>Share</span>
                  </button>

                  {/* Live Stream Button if streaming */}
                  {isStreaming && (
                    <button
                      type="button"
                      onClick={() => setIsWatching(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs sm:text-sm font-semibold hover:from-red-500 hover:to-rose-500 transition shadow-xs cursor-pointer"
                    >
                      <FiRadio className="w-4 h-4 animate-pulse" />
                      <span>Watch Live</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. PROFILE IDENTITY */}
              <div className="space-y-1 mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                    {creatorName}
                  </h1>
                  <span
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-purple-600 text-white text-xs shadow-2xs"
                    title="Verified Creator"
                  >
                    <FiCheck className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      isStreaming
                        ? "bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800/50"
                        : isOnline
                        ? "bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50"
                        : "bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isStreaming
                          ? "bg-red-500 animate-pulse"
                          : isOnline
                          ? "bg-emerald-500"
                          : "bg-zinc-400"
                      }`}
                    />
                    {isStreaming ? "Streaming Live" : isOnline ? "Online" : "Offline"}
                  </span>
                </div>
                <p className="text-sm text-[var(--muted-text)] font-medium">
                  {creatorHandle}
                </p>
              </div>

              {/* Short Bio */}
              <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap max-w-2xl mb-4">
                {profile.bio || "Welcome to my profile! Follow and subscribe to unlock exclusive content and connect."}
              </p>

              {/* Stats: Followers, Following, Posts, Media */}
              <div className="flex items-center gap-6 sm:gap-8 pt-4 border-t border-[var(--border-main)]">
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                    {followerCount.toLocaleString()}
                  </span>
                  <span className="text-xs text-[var(--muted-text)]">Followers</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                    {(profile.followingCount ?? (profile.following ? 1 : 0)).toLocaleString()}
                  </span>
                  <span className="text-xs text-[var(--muted-text)]">Following</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                    {posts.length.toLocaleString()}
                  </span>
                  <span className="text-xs text-[var(--muted-text)]">Posts</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                    {mediaPosts.length.toLocaleString()}
                  </span>
                  <span className="text-xs text-[var(--muted-text)]">Media</span>
                </div>
              </div>
            </div>
          </div>

          {/* 5. PROFILE NAVIGATION (Home | Posts | Media | About) */}
          <div className="flex items-center border-b border-[var(--border-main)] gap-1 sm:gap-6 overflow-x-auto no-scrollbar">
            {[
              { id: "home", label: "Home", icon: FiHome },
              { id: "posts", label: "Posts", count: posts.length, icon: FiImage },
              { id: "media", label: "Media", count: mediaPosts.length, icon: FiGrid },
              { id: "about", label: "About", icon: FiInfo },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-3 pt-2 px-2 text-sm sm:text-base font-semibold flex items-center gap-2 border-b-2 transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "border-purple-600 text-purple-600 dark:border-purple-400 dark:text-purple-400"
                      : "border-transparent text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        isActive
                          ? "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                          : "bg-[var(--surface-soft)] text-[var(--muted-text)]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB CONTENT AREAS */}
          <div>
            {/* TAB: HOME (Featured Content + Latest Posts) */}
            {activeTab === "home" && (
              <div className="space-y-6">
                {postsLoading ? (
                  <div className="space-y-4">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-72 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse"
                      />
                    ))}
                  </div>
                ) : posts.length > 0 ? (
                  <div className="space-y-6">
                    {/* 6. FEATURED CONTENT */}
                    {featuredPost && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 px-1">
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                            <FiStar className="w-3 h-3 fill-current" />
                          </span>
                          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                            Featured
                          </h2>
                        </div>
                        <PostCard
                          post={{
                            ...featuredPost,
                            creator: {
                              id: userId,
                              name: creatorName,
                              avatarUrl: profile.profilePicture,
                            },
                          }}
                          onChange={(patch) => patchPost(featuredPost.id, patch)}
                          onDelete={removePost}
                        />
                      </div>
                    )}

                    {/* 7. LATEST POSTS */}
                    {nonFeaturedPosts.length > 0 && (
                      <div className="space-y-3 pt-2">
                        <div className="px-1">
                          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                            Latest Posts
                          </h2>
                        </div>
                        <div className="space-y-5">
                          {nonFeaturedPosts.map((post) => (
                            <PostCard
                              key={post.id}
                              post={{
                                ...post,
                                creator: {
                                  id: userId,
                                  name: creatorName,
                                  avatarUrl: profile.profilePicture,
                                },
                              }}
                              onChange={(patch) => patchPost(post.id, patch)}
                              onDelete={removePost}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-12 text-center shadow-xs">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                      <FiImage className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-base text-[var(--text-primary)] mb-1">
                      No posts yet
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mx-auto">
                      Check back later for new content.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB: POSTS (Full Stream) */}
            {activeTab === "posts" && (
              <div>
                {postsLoading ? (
                  <div className="space-y-4">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-64 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse"
                      />
                    ))}
                  </div>
                ) : posts.length > 0 ? (
                  <div className="space-y-5">
                    {posts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={{
                          ...post,
                          creator: {
                            id: userId,
                            name: creatorName,
                            avatarUrl: profile.profilePicture,
                          },
                        }}
                        onChange={(patch) => patchPost(post.id, patch)}
                        onDelete={removePost}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-12 text-center shadow-xs">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                      <FiImage className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-base text-[var(--text-primary)] mb-1">
                      No posts yet
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mx-auto">
                      Check back later for new content.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB: MEDIA (Responsive Media Grid) */}
            {activeTab === "media" && (
              <div>
                {mediaPosts.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                    {mediaPosts.map((post) => (
                      <div
                        key={post.id}
                        className="group relative aspect-square rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 border border-[var(--border-main)] shadow-2xs"
                      >
                        {post.locked && !isSubscribed ? (
                          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-purple-900/30 to-zinc-900/80 backdrop-blur-xs">
                            <IoLockClosed className="w-6 h-6 text-purple-400 mb-1.5" />
                            <span className="text-xs font-semibold text-white">Exclusive</span>
                            <span className="text-[10px] text-zinc-300">Subscribers Only</span>
                          </div>
                        ) : post.mediaType === "VIDEO" || post.videoUrl ? (
                          <div className="relative w-full h-full">
                            <video
                              src={post.mediaUrl || post.videoUrl}
                              className="w-full h-full object-cover"
                              preload="metadata"
                            />
                            <div className="absolute top-2 right-2 p-1 rounded-md bg-black/60 text-white">
                              <FiVideo className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        ) : (
                          <img
                            src={post.mediaUrl}
                            alt={post.caption || "Media"}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            loading="lazy"
                          />
                        )}
                        {post.caption && (
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2.5">
                            <p className="text-xs text-white line-clamp-2 font-medium">
                              {post.caption}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-12 text-center shadow-xs">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                      <FiGrid className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-base text-[var(--text-primary)] mb-1">
                      No media available
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mx-auto">
                      Photos and videos uploaded by {creatorName} will show up here.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB: ABOUT (Biography & Detailed Info) */}
            {activeTab === "about" && (
              <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-5 sm:p-6 shadow-xs space-y-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] mb-2">
                    Biography
                  </h3>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                    {profile.bio || "No biography provided yet."}
                  </p>
                </div>

                <div className="border-t border-[var(--border-main)] pt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] mb-3">
                    Creator Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                      <span className="text-xs text-[var(--muted-text)] block mb-0.5">Location</span>
                      <span className="font-semibold text-[var(--text-primary)]">{profile.country || "Global"}</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                      <span className="text-xs text-[var(--muted-text)] block mb-0.5">Private Video Call</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {profile.ratePerMinute ? `${profile.ratePerMinute} pts / min` : "Free / N/A"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                      <span className="text-xs text-[var(--muted-text)] block mb-0.5">Followers</span>
                      <span className="font-semibold text-[var(--text-primary)]">{followerCount.toLocaleString()}</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                      <span className="text-xs text-[var(--muted-text)] block mb-0.5">Total Posts</span>
                      <span className="font-semibold text-[var(--text-primary)]">{posts.length}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 9. BALANCED RIGHT SIDEBAR (300-340px) */}
        <div className="w-full lg:w-[320px] shrink-0 sticky top-20 space-y-5">
          {/* ABOUT CREATOR CARD */}
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                ABOUT CREATOR
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  isStreaming
                    ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                    : isOnline
                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                    : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isStreaming
                      ? "bg-red-500 animate-pulse"
                      : isOnline
                      ? "bg-emerald-500"
                      : "bg-zinc-400"
                  }`}
                />
                {isStreaming ? "Streaming" : isOnline ? "Online" : "Offline"}
              </span>
            </div>

            {/* Short Bio */}
            {profile.bio && (
              <p className="text-xs text-[var(--muted-text)] leading-relaxed line-clamp-3">
                {profile.bio}
              </p>
            )}

            <div className="space-y-2.5 text-xs sm:text-sm pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted-text)]">Followers</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {followerCount.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted-text)]">Status</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {isStreaming ? "Live Now" : isOnline ? "Online" : "Offline"}
                </span>
              </div>
              {profile.ratePerMinute ? (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted-text)]">Private Call Rate</span>
                  <span className="font-bold text-purple-600 dark:text-purple-400">
                    {profile.ratePerMinute} pts/min
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* 1. PRIVATE CALLS (POINTS) CARD */}
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block">
                  PRIVATE CALLS
                </span>
                <p className="text-xs text-[var(--muted-text)] mt-0.5">
                  1:1 audio and video calls • Points
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[var(--muted-text)] block font-medium">Your Points</span>
                <span className="text-xs font-bold text-[var(--text-primary)]">{(balance ?? 0).toLocaleString()} pts</span>
              </div>
            </div>

            {/* Rates Overview Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex flex-col justify-between">
                <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] mb-1">
                  <FiPhone className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="font-semibold">Audio</span>
                </div>
                <span className="text-sm font-extrabold text-[var(--text-primary)]">
                  {profile.audioRatePerMinute != null && Number(profile.audioRatePerMinute) >= 0
                    ? `${Math.ceil(Number(profile.audioRatePerMinute))} pts/min`
                    : "Free"}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex flex-col justify-between">
                <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] mb-1">
                  <FiVideo className="w-3.5 h-3.5 text-purple-500" />
                  <span className="font-semibold">Video</span>
                </div>
                <span className="text-sm font-extrabold text-[var(--text-primary)]">
                  {profile.ratePerMinute != null && Number(profile.ratePerMinute) >= 0
                    ? `${Math.ceil(Number(profile.ratePerMinute))} pts/min`
                    : "Free"}
                </span>
              </div>
            </div>

            {/* Call Actions */}
            {user?.role === "fan" && user?.id !== userId && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCallModal({ open: true, type: "AUDIO_CALL" })}
                    disabled={!isOnline || outgoingCall}
                    className="py-2.5 px-3 rounded-xl font-semibold text-xs border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <FiPhone className="w-3.5 h-3.5" />
                    <span>Audio Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCallModal({ open: true, type: "PRIVATE_CALL" })}
                    disabled={!isOnline || outgoingCall}
                    className="py-2.5 px-3 rounded-xl font-semibold text-xs border border-purple-200 dark:border-purple-800/40 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/30 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <FiVideo className="w-3.5 h-3.5" />
                    <span>Video Call</span>
                  </button>
                </div>

                {!isOnline && (
                  <p className="text-[11px] text-[var(--muted-text)] text-center">
                    Creator is currently offline for calls
                  </p>
                )}
              </div>
            )}

            {outgoingCall && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleCancelCall}
                  className="w-full py-2 px-3 rounded-xl font-semibold text-xs border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/30 dark:border-red-800 dark:text-red-400 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  Cancel Call
                </button>
              </div>
            )}
          </div>

          {/* 2. SUBSCRIPTION (PRIVATE CONTENT) CARD */}
          <div className="rounded-2xl border border-purple-200/80 dark:border-purple-900/40 bg-gradient-to-b from-purple-50/40 via-[var(--surface-card)] to-[var(--surface-card)] dark:from-purple-950/20 dark:via-zinc-900 dark:to-zinc-900 p-5 shadow-xs space-y-3.5">
            <div>
              <span className="text-[11px] font-bold tracking-wider uppercase text-purple-600 dark:text-purple-400 block mb-1">
                SUBSCRIPTION
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Subscribe to unlock private content
              </h3>
              <p className="text-xs text-[var(--muted-text)] mt-1">
                Access exclusive subscriber-only photos, 4K videos, and creator feed.
              </p>
            </div>

            <ul className="space-y-2 text-xs text-[var(--text-primary)] font-medium">
              <li className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span>Exclusive subscriber-only posts</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span>Unlocked 4K photos & videos</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span>Direct supporter VIP status</span>
              </li>
            </ul>

            {isSubscribed ? (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowSubModal(true)}
                  className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs text-center bg-emerald-600 hover:bg-emerald-700 text-white transition block shadow-xs cursor-pointer"
                >
                  Active VIP Access (Manage)
                </button>
              </div>
            ) : (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowSubModal(true)}
                  className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs text-center bg-purple-600 hover:bg-purple-700 text-white transition block shadow-xs hover:shadow-md shadow-purple-600/20 active:scale-[0.98] cursor-pointer"
                >
                  Subscribe
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Creator Subscription Checkout & Management Modal */}
      <CreatorSubscriptionModal
        isOpen={showSubModal}
        onClose={() => setShowSubModal(false)}
        creator={{
          id: userId,
          name: creatorName,
          avatarUrl: profile.profilePicture,
        }}
        subscription={creatorSub}
        onSubscriptionUpdated={(updated) => setCreatorSub(updated)}
      />

      {/* Private 1:1 Call Selection Modal */}
      <PrivateCallSelectionModal
        isOpen={callModal.open}
        onClose={() => setCallModal({ open: false, type: "PRIVATE_CALL" })}
        creator={{
          id: userId,
          name: creatorName,
          avatarUrl: profile.profilePicture,
          ratePerMinute: profile.ratePerMinute,
          audioRatePerMinute: profile.audioRatePerMinute,
        }}
        initialCallType={callModal.type}
        onConfirm={(callType) => {
          setCallModal({ open: false, type: "PRIVATE_CALL" });
          handleStartCall(callType);
        }}
      />
    </div>
  );
}

export default CreatorPublicProfile;
