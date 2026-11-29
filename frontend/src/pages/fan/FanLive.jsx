import { useState, useEffect, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { useRealTimeCreators } from "../../hooks/useRealTimeCreators";
import { callsApi } from "../../api/client";
import { fetchFollowingIds } from "../../features/follow/followSlice";
import LiveStreamPlayer from "../../components/calls/LiveStreamPlayer";
import FollowButton from "../../components/FollowButton";
import {
  FiVideo,
  FiUsers,
  FiRadio,
  FiCheck,
  FiArrowLeft,
  FiX,
  FiRefreshCw,
} from "react-icons/fi";

const DEFAULT_COVERS = [
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
];

const FILTERS = [
  { id: "all", label: "All" },
  { id: "following", label: "Following" },
  { id: "popular", label: "Popular" },
  { id: "new", label: "New" },
];

function getAvatarUrl(creator) {
  let avatar =
    creator.profilePicture ||
    creator.avatarUrl ||
    creator.avatar ||
    creator.user?.avatarUrl;

  const name = creator.user?.name || creator.name || "Creator";

  if (avatar && avatar.includes("name=Creator") && name) {
    avatar = avatar.replace("name=Creator", `name=${encodeURIComponent(name)}`);
  }

  if (!avatar) {
    avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      name
    )}&background=7c3aed&color=fff&size=128`;
  }
  return avatar;
}

function getCoverUrl(creator, index = 0) {
  return (
    creator.coverImage ||
    creator.bannerUrl ||
    creator.cover ||
    creator.banner ||
    creator.streamThumbnail ||
    creator.thumbnail ||
    DEFAULT_COVERS[index % DEFAULT_COVERS.length]
  );
}

function getUsername(creator) {
  if (creator.username) return creator.username.replace(/^@/, "");
  const name = creator.user?.name || creator.name || "creator";
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function LiveStreamCard({
  creator,
  index,
  onWatchLive,
  isWatchingLoading,
}) {
  const creatorName = creator.user?.name || creator.name || "Creator";
  const username = getUsername(creator);
  const avatarUrl = getAvatarUrl(creator);
  const coverUrl = getCoverUrl(creator, index);
  const streamTitle =
    creator.streamTitle ||
    creator.title ||
    `${creatorName}'s Live Broadcast`;
  const streamDescription =
    creator.bio ||
    "Watch live stream, chat in real time, and discover new streams.";

  const viewerCountText =
    creator.viewerCount != null
      ? `${
          creator.viewerCount >= 1000
            ? (creator.viewerCount / 1000).toFixed(1) + "K"
            : creator.viewerCount
        } viewers`
      : creator.viewers != null
      ? `${creator.viewers} viewers`
      : null;

  return (
    <div className="group rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm hover:shadow-md hover:border-purple-300 dark:hover:border-purple-600/50 transition-all duration-200 flex flex-col justify-between">
      {/* 1. Live Preview / Cover Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden bg-gray-900">
        <img
          src={coverUrl}
          alt={`${creatorName} stream preview`}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          onError={(e) => {
            e.target.src = DEFAULT_COVERS[index % DEFAULT_COVERS.length];
          }}
        />

        {/* Subtle Dark Gradient Overlay for Badge Contrast */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30 pointer-events-none" />

        {/* 🔴 LIVE indicator + Viewer Count Overlay */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-600 text-white shadow-md">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            LIVE
          </span>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-black/60 text-white backdrop-blur-md border border-white/10 shadow-sm">
            <FiUsers className="w-3.5 h-3.5 text-red-400" />
            <span>{viewerCountText || "Live Now"}</span>
          </span>
        </div>
      </div>

      {/* 2. Card Info Area */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Creator Profile Row */}
          <div className="flex items-start gap-3">
            <Link
              to={`/creators/${creator.userId}`}
              className="relative shrink-0 block group/avatar"
            >
              <img
                src={avatarUrl}
                alt={creatorName}
                className="w-11 h-11 rounded-full object-cover border border-gray-200 dark:border-zinc-700 ring-2 ring-purple-500/20 group-hover/avatar:ring-purple-500 transition-all"
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    creatorName
                  )}&background=7c3aed&color=fff&size=128`;
                }}
              />
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-red-500 border-2 border-white dark:border-zinc-900" />
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Link
                  to={`/creators/${creator.userId}`}
                  className="font-bold text-sm text-gray-900 dark:text-white hover:text-purple-600 dark:hover:text-purple-400 transition truncate no-underline"
                >
                  {creatorName}
                </Link>
                <span
                  className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-blue-500/20 text-blue-500 text-[10px]"
                  title="Verified Creator"
                >
                  <FiCheck className="w-2.5 h-2.5" />
                </span>
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500 truncate mt-0.5">
                @{username}
              </p>
            </div>
          </div>

          {/* Stream Title */}
          <h3 className="font-semibold text-sm text-gray-900 dark:text-white mt-3 line-clamp-1">
            {streamTitle}
          </h3>

          {/* Short Description */}
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
            {streamDescription}
          </p>
        </div>

        {/* 3. "Watch Live" Button */}
        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onWatchLive(creator)}
            disabled={isWatchingLoading}
            className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs sm:text-sm text-white bg-purple-600 hover:bg-purple-700 active:scale-[0.99] disabled:opacity-60 shadow-sm shadow-purple-600/20 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <FiRadio className="w-4 h-4 animate-pulse text-red-400" />
            <span>{isWatchingLoading ? "Joining..." : "Watch Live"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function FanLive() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token } = useSelector((state) => state.auth);
  const followingIds = useSelector((state) => state.follow?.followingIds || []);

  const {
    creators: liveStreamers,
    loading,
    error,
    refresh,
  } = useRealTimeCreators(token, "live");

  const [activeFilter, setActiveFilter] = useState("all");
  const [loadingStreamId, setLoadingStreamId] = useState(null);
  const [watchingStream, setWatchingStream] = useState(null);

  // Load followed creator IDs once so the Following filter works accurately
  useEffect(() => {
    if (token) {
      dispatch(fetchFollowingIds());
    }
  }, [dispatch, token]);

  // Handle stream list filters (All, Following, Popular, New) using existing data
  const filteredStreamers = useMemo(() => {
    let list = [...liveStreamers];

    if (activeFilter === "following") {
      list = list.filter((c) => followingIds.includes(c.userId));
    } else if (activeFilter === "popular") {
      list.sort((a, b) => {
        const aMetric =
          (a.viewerCount ?? 0) ||
          (a.followerCount ?? 0) ||
          Number(a.ratePerMinute ?? 0);
        const bMetric =
          (b.viewerCount ?? 0) ||
          (b.followerCount ?? 0) ||
          Number(b.ratePerMinute ?? 0);
        return bMetric - aMetric;
      });
    } else if (activeFilter === "new") {
      list.sort((a, b) => {
        const aDate = new Date(a.createdAt || 0).getTime();
        const bDate = new Date(b.createdAt || 0).getTime();
        return bDate - aDate;
      });
    }

    return list;
  }, [liveStreamers, activeFilter, followingIds]);

  // Open existing live-stream viewing experience
  const handleWatchLive = async (creator) => {
    setLoadingStreamId(creator.userId);
    try {
      const { data } = await callsApi.activeLivestream(token, creator.userId);
      const call = data?.data;
      if (call?.id) {
        setWatchingStream({
          callId: call.id,
          creator,
        });
        return;
      }
    } catch {
      // If error or call not resolved, navigate to public profile with live player
    } finally {
      setLoadingStreamId(null);
    }
    navigate(`/creators/${creator.userId}`);
  };

  return (
    <div className="w-full pb-16">
      {/* ==================================================
          PAGE HEADER
          🔴 Live Stream
          "Watch creators live, interact in real time, and discover new streams."
         ================================================== */}
      <div className="my-6 sm:my-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-xl sm:text-2xl select-none" role="img" aria-label="Live">
              🔴
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Live Stream
            </h1>

            {liveStreamers.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-600 border border-red-500/20">
                <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                {liveStreamers.length} Streaming Live
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Watch creators live, interact in real time, and discover new streams.
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          title="Refresh streams"
          className="self-start sm:self-auto p-2 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-gray-600 dark:text-zinc-400 hover:text-purple-600 dark:hover:text-purple-400 hover:border-purple-300 transition cursor-pointer"
        >
          <FiRefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm mb-6 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={refresh}
            className="text-xs underline font-semibold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* ==================================================
          FILTERS
          All / Following / Popular / New
         ================================================== */}
      <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {FILTERS.map((f) => {
          const isActive = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-purple-600 text-white shadow-sm shadow-purple-600/25"
                  : "bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-800"
              }`}
            >
              {f.label}
              {f.id === "following" && followingIds.length > 0 && (
                <span
                  className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400"
                  }`}
                >
                  {
                    liveStreamers.filter((c) =>
                      followingIds.includes(c.userId)
                    ).length
                  }
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================================================
          STREAMS CONTENT AREA
         ================================================== */}
      {loading ? (
        /* Loading Skeleton */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm animate-pulse"
            >
              <div className="aspect-video w-full bg-gray-200 dark:bg-zinc-800" />
              <div className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-zinc-800" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-4 bg-gray-200 dark:bg-zinc-800 rounded w-2/3" />
                    <div className="h-3 bg-gray-200 dark:bg-zinc-800 rounded w-1/3" />
                  </div>
                </div>
                <div className="h-4 bg-gray-200 dark:bg-zinc-800 rounded w-4/5" />
                <div className="h-3 bg-gray-200 dark:bg-zinc-800 rounded w-full" />
                <div className="h-9 bg-gray-200 dark:bg-zinc-800 rounded-xl w-full mt-2" />
              </div>
            </div>
          ))}
        </div>
      ) : liveStreamers.length === 0 ? (
        /* ==================================================
            EMPTY STATE
            🔴 Live Stream
            "No live streams right now"
            "Creators you follow aren't live at the moment. Explore creators and come back when they go live."
            Button: "Find Creators"
           ================================================== */
        <div className="rounded-3xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-14 text-center flex flex-col items-center justify-center max-w-xl mx-auto my-12 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/30 flex items-center justify-center mb-4">
            <FiVideo className="w-7 h-7" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/30 mb-3">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            Live Stream
          </div>

          <h3 className="font-bold text-lg sm:text-xl text-gray-900 dark:text-white">
            No live streams right now
          </h3>

          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-md mt-2 mb-6 leading-relaxed">
            Creators you follow aren't live at the moment. Explore creators and come back when they go live.
          </p>

          <Link
            to="/fan/online"
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-purple-600 hover:bg-purple-700 text-white transition shadow-sm shadow-purple-600/20 no-underline cursor-pointer"
          >
            Find Creators
          </Link>
        </div>
      ) : filteredStreamers.length === 0 && activeFilter === "following" ? (
        /* Empty State for Following filter */
        <div className="rounded-3xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-12 text-center flex flex-col items-center justify-center max-w-xl mx-auto my-10 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900/30 flex items-center justify-center mb-4">
            <FiUsers className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base sm:text-lg text-gray-900 dark:text-white">
            No followed creators are currently live
          </h3>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-sm mt-1.5 mb-5 leading-relaxed">
            None of the creators you follow are streaming right now. Switch to All to discover other live creators.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-purple-600 hover:bg-purple-700 text-white transition shadow-sm cursor-pointer"
          >
            View All Live Streams
          </button>
        </div>
      ) : (
        /* ==================================================
            RESPONSIVE GRID WHEN STREAMS ARE AVAILABLE
            Desktop: 3-4 columns
            Tablet: 2 columns
            Mobile: 1 column
           ================================================== */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredStreamers.map((creator, index) => (
            <LiveStreamCard
              key={creator.userId}
              creator={creator}
              index={index}
              onWatchLive={handleWatchLive}
              isWatchingLoading={loadingStreamId === creator.userId}
            />
          ))}
        </div>
      )}

      {/* ==================================================
          LIVE STREAM PLAYER OVERLAY (When "Watch Live" is active)
          Supports video stream, creator info, viewer count, live chat, follow, gifts, close navigation
         ================================================== */}
      {watchingStream && (
        <div className="fixed inset-0 z-[1050] bg-black/95 backdrop-blur-md flex flex-col justify-between overflow-hidden">
          {/* Top Bar Navigation & Creator Info */}
          <div className="w-full bg-zinc-950/90 border-b border-zinc-800 px-4 py-3 flex items-center justify-between z-20 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setWatchingStream(null)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
              >
                <FiArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back to Streams</span>
              </button>

              <div className="h-5 w-[1px] bg-zinc-800 hidden sm:block shrink-0" />

              <Link
                to={`/creators/${watchingStream.creator.userId}`}
                className="flex items-center gap-2.5 text-inherit no-underline group min-w-0"
              >
                <img
                  src={getAvatarUrl(watchingStream.creator)}
                  alt={watchingStream.creator.user?.name || "Creator"}
                  className="w-8 h-8 rounded-full object-cover border border-purple-500/40 shrink-0"
                  onError={(e) => {
                    e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                      watchingStream.creator.user?.name || "C"
                    )}&background=7c3aed&color=fff&size=128`;
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-white text-xs sm:text-sm font-bold group-hover:text-purple-300 transition truncate">
                      {watchingStream.creator.user?.name || "Creator"}
                    </span>
                    <span className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-blue-500/30 text-blue-400 text-[9px]">
                      <FiCheck className="w-2 h-2" />
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white shrink-0 ml-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-400 block truncate -mt-0.5">
                    @{getUsername(watchingStream.creator)}
                  </span>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <FollowButton
                creatorUserId={watchingStream.creator.userId}
                initialFollowing={followingIds.includes(
                  watchingStream.creator.userId
                )}
                size="sm"
              />
              <button
                type="button"
                onClick={() => setWatchingStream(null)}
                className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
                aria-label="Close player"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Existing Live Stream Player Container */}
          <div className="flex-1 relative w-full h-full overflow-hidden">
            <LiveStreamPlayer
              callId={watchingStream.callId}
              creatorName={
                watchingStream.creator.user?.name ||
                watchingStream.creator.name ||
                "Creator"
              }
              onLeave={() => setWatchingStream(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default FanLive;
