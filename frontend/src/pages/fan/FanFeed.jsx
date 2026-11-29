import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiCompass, FiAlertCircle, FiRefreshCw } from "react-icons/fi";
import { postsApi } from "../../api/client";
import PostCard from "../../components/posts/PostCard";
import PostFilters from "../../components/posts/PostFilters";
import FeedSidebar from "../../components/posts/FeedSidebar";

const EMPTY_FILTERS = { q: "", tags: [], type: "ALL" };

// Skeleton Loader Component
function PostSkeleton() {
  return (
    <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs animate-pulse mb-5">
      {/* Header skeleton */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gray-100 dark:bg-zinc-800 shrink-0" />
          <div className="flex flex-col gap-1.5">
            <div className="w-32 h-3.5 rounded bg-gray-100 dark:bg-zinc-800" />
            <div className="w-20 h-2.5 rounded bg-gray-100 dark:bg-zinc-800" />
          </div>
        </div>
        <div className="w-20 h-7 rounded-xl bg-gray-100 dark:bg-zinc-800" />
      </div>

      {/* Caption skeleton */}
      <div className="space-y-2 mb-4">
        <div className="w-full h-3 rounded bg-gray-100 dark:bg-zinc-800" />
        <div className="w-4/5 h-3 rounded bg-gray-100 dark:bg-zinc-800" />
        <div className="w-1/2 h-3 rounded bg-gray-100 dark:bg-zinc-800" />
      </div>

      {/* Media skeleton */}
      <div className="w-full h-64 sm:h-72 rounded-2xl bg-gray-100 dark:bg-zinc-800 mb-4" />

      {/* Actions skeleton */}
      <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-zinc-800">
        <div className="flex items-center gap-6">
          <div className="w-12 h-4 rounded bg-gray-100 dark:bg-zinc-800" />
          <div className="w-12 h-4 rounded bg-gray-100 dark:bg-zinc-800" />
          <div className="w-12 h-4 rounded bg-gray-100 dark:bg-zinc-800" />
        </div>
        <div className="w-6 h-6 rounded bg-gray-100 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

function FanFeed() {
  const token = useSelector((state) => state.auth.token);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  // "For you" (all creators) vs "Following" (creators followed by user)
  const [scope, setScope] = useState("all");
  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadFeed = useCallback(async (isCancelled = () => false) => {
    if (!token) return;
    setLoading(true);
    setError("");

    try {
      // Backend validates type: "ALL" | "IMAGE" | "TEXT".
      // If "VIDEO" is selected in UI, we fetch "ALL" from API and filter video media client-side
      const apiType = filters.type === "VIDEO" ? "ALL" : filters.type;
      const params = { limit: 30, type: apiType };
      if (filters.q) params.q = filters.q;
      if (filters.tags.length) params.tags = filters.tags.join(",");
      if (scope === "following") params.following = true;

      const { data } = await postsApi.feed(token, params);
      if (isCancelled()) return;

      let list = data.data.posts || [];

      // Enrich with stored vault videos
      try {
        const storedVideos = JSON.parse(
          localStorage.getItem("fappy_post_videos") ||
          localStorage.getItem("zenvio_post_videos") ||
          "{}"
        );
        list = list.map((p) => {
          const v = storedVideos[p.id];
          if (v) {
            return {
              ...p,
              videoUrl: v.videoUrl,
              mediaUrl: v.videoUrl || p.mediaUrl,
              thumbnailUrl: v.thumbnail,
              selectedVaultVideo: v,
            };
          }
          return p;
        });
      } catch {}

      if (filters.type === "VIDEO") {
        list = list.filter(
          (p) =>
            p.videoUrl ||
            p.mediaType === "VIDEO" ||
            (p.mediaUrl && p.mediaUrl.match(/\.(mp4|webm|ogg|mov)$/i))
        );
      }

      setPosts(list);
      setTotal(filters.type === "VIDEO" ? list.length : data.data.total || 0);
    } catch (err) {
      if (!isCancelled()) {
        setError(err.response?.data?.message || "Couldn't load feed posts.");
      }
    } finally {
      if (!isCancelled()) {
        setLoading(false);
      }
    }
  }, [token, filters, scope]);

  useEffect(() => {
    let cancelled = false;
    loadFeed(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadFeed]);

  // Patch a post in place upon like, unlike, or share
  const patchPost = useCallback((postId, patch) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, ...patch } : p))
    );
  }, []);

  const updateFilters = useCallback((patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  // Clicking a tag pill filters feed down to that tag
  const filterByTag = useCallback((tag) => {
    setFilters((prev) =>
      prev.tags.includes(tag) ? prev : { ...prev, tags: [...prev.tags, tag] }
    );
  }, []);

  const handlePostSelect = useCallback((selectedPost) => {
    if (selectedPost?.caption) {
      updateFilters({ q: selectedPost.caption.slice(0, 24) });
    }
  }, [updateFilters]);

  const filtering =
    !!filters.q || filters.tags.length > 0 || filters.type !== "ALL";

  return (
    <main className="w-full min-h-[85vh] py-6 sm:py-8">
      {/* Centered responsive container with comfortable max-width */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Two-Column Responsive Layout: Left Main Feed (8 cols), Right Sidebar (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ==================================================
              LEFT / CENTER: MAIN FEED
             ================================================== */}
          <div className="lg:col-span-8 min-w-0 w-full">
            {/* 1. Feed Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-gray-100 dark:border-zinc-800">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
                  Feed
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  Explore the latest exclusive stories, photos and videos from creators.
                </p>
              </div>

              {/* Scope Tabs: [ For You ] [ Following ] */}
              <div
                className="inline-flex p-1 rounded-2xl bg-gray-100 dark:bg-zinc-800/80 border border-gray-200 dark:border-zinc-700/60 self-start sm:self-auto"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "all"}
                  onClick={() => setScope("all")}
                  className={`px-5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    scope === "all"
                      ? "bg-purple-600 text-white shadow-sm"
                      : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  For You
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "following"}
                  onClick={() => setScope("following")}
                  className={`px-5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    scope === "following"
                      ? "bg-purple-600 text-white shadow-sm"
                      : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  Following
                </button>
              </div>
            </div>

            {/* 2. Compact Search & Filter Bar */}
            <PostFilters
              filters={filters}
              onChange={updateFilters}
              resultCount={total}
            />

            {/* 3. Error Banner */}
            {error && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 mb-5 flex items-center justify-between gap-3 text-red-500 text-xs sm:text-sm">
                <div className="flex items-center gap-2">
                  <FiAlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => loadFeed()}
                  className="px-3 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  <FiRefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {/* 4. Post Feed Content */}
            {loading ? (
              /* Skeleton Loaders */
              <div className="flex flex-col">
                <PostSkeleton />
                <PostSkeleton />
                <PostSkeleton />
              </div>
            ) : posts.length === 0 ? (
              /* ==================================================
                  NO POSTS / EMPTY STATE
                  "No posts yet"
                  "Follow creators to see their latest content here."
                  [Explore Creators]
                 ================================================== */
              <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-12 text-center my-4 shadow-xs flex flex-col items-center">
                <div className="w-16 h-16 rounded-2xl bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900/30 flex items-center justify-center mb-4">
                  <FiCompass className="w-7 h-7" />
                </div>

                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1.5">
                  {filtering ? "No matching posts" : "No posts yet"}
                </h3>

                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-sm mb-6 leading-relaxed">
                  {filtering
                    ? "No posts matched your current search or tags. Try clearing filters or searching for something else."
                    : "Follow creators to see their latest content here."}
                </p>

                {filtering ? (
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition cursor-pointer"
                  >
                    Clear all filters
                  </button>
                ) : (
                  <Link
                    to="/fan/online"
                    className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition no-underline cursor-pointer inline-flex items-center gap-2"
                  >
                    <FiCompass className="w-4 h-4" />
                    <span>Explore Creators</span>
                  </Link>
                )}
              </div>
            ) : (
              /* Real Post Feed List */
              <div className="flex flex-col">
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onChange={(patch) => patchPost(post.id, patch)}
                    onTagClick={filterByTag}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ==================================================
              RIGHT: SMALL DISCOVERY SIDEBAR (Desktop Only)
             ================================================== */}
          <div className="hidden lg:block lg:col-span-4 sticky top-20">
            <FeedSidebar
              onTagClick={filterByTag}
              onPostSelect={handlePostSelect}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

export default FanFeed;
