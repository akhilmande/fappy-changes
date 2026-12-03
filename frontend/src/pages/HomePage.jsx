import { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  FiCompass,
  FiRefreshCw,
  FiX,
  FiSearch,
  FiTag,
  FiBookmark,
  FiUsers,
  FiActivity,
  FiAlertCircle,
} from "react-icons/fi";
import { postsApi, availabilityApi } from "../api/client";
import { subscribeSocketEvent } from "../services/socket";
import { toastShown } from "../features/ui/toastSlice";

// Components
import HomeSidebar from "../components/home/HomeSidebar";
import HomeComposer from "../components/home/HomeComposer";
import HomePostCard from "../components/home/HomePostCard";
import HomeDiscoverSidebar from "../components/home/HomeDiscoverSidebar";
import HomeMobileNav from "../components/home/HomeMobileNav";
import CreatePostModal from "../components/home/CreatePostModal";
import ShareModal from "../components/home/ShareModal";
import TipModal from "../components/home/TipModal";
import HomeNotificationsView from "../components/home/HomeNotificationsView";

const BOOKMARKS_STORAGE_KEY_PREFIX = "fappy_bookmarks_";
const LEGACY_BOOKMARKS_STORAGE_KEY_PREFIX = "zenvio_bookmarks_";



function HomePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);

  // Tabs: 'for-you' | 'following' | 'latest' | 'bookmarks'
  const [activeTab, setActiveTab] = useState("for-you");
  const [activeNav, setActiveNav] = useState("home");

  // Redirect ADMIN users to existing Admin Dashboard
  useEffect(() => {
    if (user?.role?.toLowerCase() === "admin") {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [user, navigate]);

  // Posts Feed State
  const [posts, setPosts] = useState([]);
  const [onlineStatusById, setOnlineStatusById] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [totalPosts, setTotalPosts] = useState(0);

  // Search & Tag Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("");

  // Modals State
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [shareModalState, setShareModalState] = useState({
    isOpen: false,
    url: "",
    title: "",
  });
  const [tipModalState, setTipModalState] = useState({
    isOpen: false,
    creatorName: "",
    creatorId: "",
  });

  // Bookmarks State (Stored per user in localStorage)
  const bookmarksStorageKey = user?.id
    ? `${BOOKMARKS_STORAGE_KEY_PREFIX}${user.id}`
    : `${BOOKMARKS_STORAGE_KEY_PREFIX}guest`;

  const [bookmarkedPostIds, setBookmarkedPostIds] = useState(() => {
    try {
      const saved = localStorage.getItem(bookmarksStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [unreadNotificationCount, setUnreadNotificationCount] = useState(() => {
    const lastRead = localStorage.getItem("fappy_notifications_read_at") || localStorage.getItem("zenvio_notifications_read_at");
    return lastRead ? 0 : 1;
  });

  // Save bookmarks to localStorage whenever changed
  useEffect(() => {
    try {
      localStorage.setItem(bookmarksStorageKey, JSON.stringify(bookmarkedPostIds));
    } catch {
      // ignore
    }
  }, [bookmarkedPostIds, bookmarksStorageKey]);

  // Toggle Bookmark
  const handleToggleBookmark = useCallback(
    (postId) => {
      setBookmarkedPostIds((prev) => {
        const exists = prev.includes(postId);
        let next;
        if (exists) {
          next = prev.filter((id) => id !== postId);
          dispatch(toastShown({ type: "info", message: "Removed from bookmarks" }));
        } else {
          next = [postId, ...prev];
          dispatch(toastShown({ type: "success", message: "Saved to bookmarks!" }));
        }
        return next;
      });
    },
    [dispatch]
  );

  // Fetch Feed Data from existing backend API
  const fetchFeed = useCallback(
    async (isManualRefresh = false) => {
      if (!token) return;

      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      setError("");

      try {
        const params = {
          limit: 30,
          type: "ALL",
        };

        if (searchQuery.trim()) {
          params.q = searchQuery.trim();
        }

        if (selectedTag) {
          params.tags = selectedTag;
        }

        if (activeTab === "following") {
          params.following = true;
        }

        const response = await postsApi.feed(token, params);
        let fetched = response.data?.data?.posts || [];

        // Enrich live feed posts with stored vault videos
        try {
          const storedVideos = JSON.parse(
            localStorage.getItem("fappy_post_videos") ||
            localStorage.getItem("zenvio_post_videos") ||
            "{}"
          );
          fetched = fetched.map((p) => {
            const v = storedVideos[p.id];
            if (v) {
              return {
                ...p,
                videoUrl: v.videoUrl,
                mediaUrl: v.videoUrl || p.mediaUrl,
                thumbnailUrl: v.thumbnail,
                hasPlayBtn: true,
                badgeTitle: "VIDEO DROP",
                badgeSub: v.title,
                selectedVaultVideo: v,
              };
            }
            return p;
          });
        } catch { }

        let combined = fetched;

        // If 'latest' tab is active, sort by createdAt descending
        if (activeTab === "latest") {
          combined = [...combined].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }

        setPosts(combined);
        setTotalPosts(combined.length);
      } catch (err) {
        setError(
          err.response?.data?.message ||
          "Unable to load the feed. Check connection and refresh."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, activeTab, searchQuery, selectedTag]
  );

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  // Keep creator presence badges in the Home feed and discovery sidebar accurate.
  useEffect(() => {
    if (!token) {
      setOnlineStatusById(null);
      return undefined;
    }
    let cancelled = false;

    const refreshOnline = async () => {
      try {
        const res = await availabilityApi.online(token, { limit: 100 });
        if (cancelled) return;
        const creators = res.data?.data?.creators || [];
        const next = {};
        creators.forEach((c) => {
          const id = c.userId || c.id;
          if (id) next[id] = c.status || "online";
        });
        setOnlineStatusById(next);
      } catch {
        // best-effort presence sync
      }
    };

    refreshOnline();

    const unsubUpdate = subscribeSocketEvent("availability:update", ({ userId, isOnline, status }) => {
      if (!userId) return;
      setOnlineStatusById((prev) => {
        const next = { ...prev };
        if (isOnline || (status && status !== "offline")) {
          next[userId] = status || "online";
        } else {
          delete next[userId];
        }
        return next;
      });
    });
    const unsubConnect = subscribeSocketEvent("connect", refreshOnline);

    return () => {
      cancelled = true;
      unsubUpdate();
      unsubConnect();
    };
  }, [token]);

  // When a new post is created in composer or modal, prepend it immediately
  const handlePostCreated = useCallback((newPost) => {
    setPosts((prev) => [newPost, ...prev]);
    setTotalPosts((prev) => prev + 1);
  }, []);

  // Update like status in-place
  const handlePostLikeChange = useCallback((postId, patch) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, ...patch } : p))
    );
  }, []);

  const handlePostDeleted = useCallback((postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setTotalPosts((prev) => Math.max(0, prev - 1));
  }, []);

  // Trigger Share Modal
  const handleShareClick = useCallback((post) => {
    const postUrl = `${window.location.origin}/posts/${post.id}`;
    setShareModalState({
      isOpen: true,
      url: postUrl,
      title: `Share post by ${post.creator?.name || "Creator"}`,
    });

    if (token) {
      postsApi.share(token, post.id).catch(() => { });
    }
  }, [token]);

  // Trigger Tip Modal
  const handleTipClick = useCallback((post) => {
    setTipModalState({
      isOpen: true,
      creatorName: post.creator?.name || "Creator",
      creatorId: post.creator?.id || post.creatorId,
    });
  }, []);

  // Filter posts if Bookmarks tab is active
  const displayedPosts = useMemo(() => {
    if (activeTab === "bookmarks") {
      return posts.filter((p) => bookmarkedPostIds.includes(p.id));
    }
    return posts;
  }, [posts, activeTab, bookmarkedPostIds]);

  // Sidebar navigation handler
  const handleSidebarNavClick = (navKey) => {
    setActiveNav(navKey);
    if (navKey === "home") {
      setActiveTab("for-you");
      setSelectedTag("");
      setSearchQuery("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (navKey === "bookmarks") {
      setActiveTab("bookmarks");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (navKey === "notifications") {
      setUnreadNotificationCount(0);
      localStorage.setItem("fappy_notifications_read_at", new Date().toISOString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="w-full min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] pb-20 md:pb-10">
      {/* Container: 3-column Layout on Desktop */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex justify-center gap-6 lg:gap-8">

          {/* ========================================================
              LEFT COLUMN: Sticky Navigation Sidebar (Desktop)
             ======================================================== */}
          <div className="hidden md:block">
            <HomeSidebar
              activeNav={activeNav}
              onNavClick={handleSidebarNavClick}
              onCreatePostClick={() => setCreatePostOpen(true)}
              bookmarkCount={bookmarkedPostIds.length}
              notificationCount={unreadNotificationCount}
            />
          </div>

          {/* ========================================================
              CENTER COLUMN: Main Feed (Header, Tabs, Composer, Posts)
             ======================================================== */}
          <main className="w-full md:w-[620px] lg:w-[640px] max-w-[640px] shrink-0 min-w-0 py-4">
            {activeNav === "notifications" ? (
              <HomeNotificationsView onMarkAllRead={() => setUnreadNotificationCount(0)} />
            ) : (
              <>
                {/* 1. Header Bar: "HOME" */}
                <div className="sticky top-0 z-20 bg-[var(--bg-primary)]/95 backdrop-blur-md pb-3 pt-1 border-b border-[var(--border-main)]/60 mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
                      HOME
                    </h1>
                    {totalPosts > 0 && !loading && (
                      <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--muted-text)]">
                        {totalPosts} {totalPosts === 1 ? "post" : "posts"}
                      </span>
                    )}
                  </div>

                  {/* Refresh Feed Button */}
                  <button
                    type="button"
                    onClick={() => fetchFeed(true)}
                    disabled={refreshing || loading}
                    className="p-2 rounded-xl text-[var(--muted-text)] hover:text-purple-400 hover:bg-[var(--surface-soft)] transition cursor-pointer disabled:opacity-50"
                    title="Refresh feed"
                    aria-label="Refresh feed"
                  >
                    <FiRefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-purple-400" : ""}`} />
                  </button>
                </div>

                {/* 2. Feed Tabs: "For You" | "Following" | "Latest" */}
                <div className="flex items-center justify-between gap-2 mb-5 p-1 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                  <div className="flex items-center gap-1 sm:gap-2 flex-1">
                    {[
                      { key: "for-you", label: "For You" },
                      { key: "following", label: "Following" },
                      { key: "latest", label: "Latest" },
                    ].map((tab) => {
                      const isActive = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => {
                            setActiveTab(tab.key);
                            setActiveNav("home");
                          }}
                          className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer text-center ${isActive
                            ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30"
                            : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-main)]"
                            }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Bookmarks quick tab if has bookmarked */}
                  {bookmarkedPostIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("bookmarks");
                        setActiveNav("bookmarks");
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${activeTab === "bookmarks"
                        ? "bg-purple-600 text-white shadow-md"
                        : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                        }`}
                      title="View Saved Posts"
                    >
                      <FiBookmark className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Saved</span>
                      <span>({bookmarkedPostIds.length})</span>
                    </button>
                  )}
                </div>

                {/* Active Tag or Search Filter Pill */}
                {(selectedTag || searchQuery) && (
                  <div className="mb-4 flex items-center gap-2 flex-wrap">
                    {selectedTag && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-600/20 text-purple-300 border border-purple-500/40">
                        <FiTag className="w-3 h-3" />
                        <span>#{selectedTag}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedTag("")}
                          className="ml-1 hover:text-white cursor-pointer"
                        >
                          <FiX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {searchQuery && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-600/20 text-indigo-300 border border-indigo-500/40">
                        <FiSearch className="w-3 h-3" />
                        <span>&ldquo;{searchQuery}&rdquo;</span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="ml-1 hover:text-white cursor-pointer"
                        >
                          <FiX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Post Composer (Inline) */}
                <HomeComposer onPostCreated={handlePostCreated} inline={true} />

                {/* 4. Feed Content / Posts List */}
                {error && (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs sm:text-sm mb-6 flex items-start gap-3">
                    <FiAlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-semibold">{error}</p>
                      <button
                        type="button"
                        onClick={() => fetchFeed()}
                        className="mt-2 text-xs font-bold text-white bg-rose-600 px-3 py-1.5 rounded-lg hover:bg-rose-500 cursor-pointer"
                      >
                        Retry Loading
                      </button>
                    </div>
                  </div>
                )}

                {loading ? (
                  /* Loading Skeletons */
                  <div className="flex flex-col gap-5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-5 animate-pulse flex flex-col gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-[var(--surface-soft)] shrink-0" />
                          <div className="flex-1 space-y-2">
                            <div className="h-4 bg-[var(--surface-soft)] rounded w-1/3" />
                            <div className="h-3 bg-[var(--surface-soft)] rounded w-1/4" />
                          </div>
                        </div>
                        <div className="h-16 bg-[var(--surface-soft)] rounded-xl" />
                        <div className="h-48 bg-[var(--surface-soft)] rounded-2xl" />
                      </div>
                    ))}
                  </div>
                ) : displayedPosts.length === 0 ? (
                  /* Empty Feed State */
                  <div className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-8 sm:p-12 text-center flex flex-col items-center justify-center my-4">
                    <div className="w-16 h-16 rounded-3xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-center text-purple-400 mb-4 shadow-inner">
                      {activeTab === "bookmarks" ? (
                        <FiBookmark className="w-8 h-8" />
                      ) : activeTab === "following" ? (
                        <FiUsers className="w-8 h-8" />
                      ) : (
                        <FiActivity className="w-8 h-8" />
                      )}
                    </div>

                    <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                      {activeTab === "bookmarks"
                        ? "No saved bookmarks yet"
                        : activeTab === "following"
                          ? "Your Following feed is quiet"
                          : searchQuery || selectedTag
                            ? "No posts found matching filter"
                            : "No posts yet"}
                    </h3>

                    <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mt-1.5 mb-5 leading-relaxed">
                      {activeTab === "bookmarks"
                        ? "Tap the bookmark icon on any post card to save it here for quick access."
                        : activeTab === "following"
                          ? "Follow more creators to curate your personalized stream of updates."
                          : searchQuery || selectedTag
                            ? "Try adjusting your search terms or clearing tag filters."
                            : "Be the first to share something amazing or explore creators!"}
                    </p>

                    {activeTab === "following" ? (
                      <Link
                        to="/fan/online"
                        className="px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 shadow-md shadow-purple-600/30 no-underline"
                      >
                        Discover Creators to Follow
                      </Link>
                    ) : searchQuery || selectedTag ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedTag("");
                        }}
                        className="px-5 py-2.5 rounded-full text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition cursor-pointer"
                      >
                        Clear All Filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCreatePostOpen(true)}
                        className="px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 shadow-md shadow-purple-600/30 transition cursor-pointer"
                      >
                        Create First Post
                      </button>
                    )}
                  </div>
                ) : (
                  /* Posts Feed */
                  <div className="w-full flex flex-col gap-5">
                    {displayedPosts.map((post) => (
                      <HomePostCard
                        key={post.id}
                        post={post}
                        creatorStatus={onlineStatusById?.[post.creator?.id]}
                        onLikeChange={handlePostLikeChange}
                        onShareClick={handleShareClick}
                        onTipClick={handleTipClick}
                        isBookmarked={bookmarkedPostIds.includes(post.id)}
                        onBookmarkToggle={handleToggleBookmark}
                        onTagClick={(tag) => setSelectedTag(tag)}
                        onDelete={handlePostDeleted}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </main>

          {/* ========================================================
              RIGHT COLUMN: Sticky Discovery Sidebar (Desktop)
             ======================================================== */}
          <div className="hidden xl:block">
            <HomeDiscoverSidebar
              searchQuery={searchQuery}
              onlineStatusById={onlineStatusById}
              onSearchChange={(q) => setSearchQuery(q)}
              onTagClick={(tag) => setSelectedTag(tag)}
              onPostSelect={(post) => {
                navigate(`/posts/${post.id}`);
              }}
            />
          </div>

        </div>
      </div>

      {/* ========================================================
          MOBILE BOTTOM NAVIGATION BAR
         ======================================================== */}
      <HomeMobileNav
        activeTab={activeNav}
        onHomeClick={() => {
          setActiveNav("home");
          setActiveTab("for-you");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onCreateClick={() => setCreatePostOpen(true)}
      />

      {/* ========================================================
          MODALS: Create Post, Share, Tip
         ======================================================== */}
      <CreatePostModal
        isOpen={createPostOpen}
        onClose={() => setCreatePostOpen(false)}
        onPostCreated={handlePostCreated}
      />

      <ShareModal
        isOpen={shareModalState.isOpen}
        onClose={() =>
          setShareModalState({ isOpen: false, url: "", title: "" })
        }
        url={shareModalState.url}
        title={shareModalState.title}
      />

      <TipModal
        isOpen={tipModalState.isOpen}
        onClose={() =>
          setTipModalState({ isOpen: false, creatorName: "", creatorId: "" })
        }
        creatorName={tipModalState.creatorName}
        creatorId={tipModalState.creatorId}
      />
    </div>
  );
}

export default HomePage;
