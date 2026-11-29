import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  FiPlus,
  FiEdit3,
  FiTrash2,
  FiGlobe,
  FiLock,
  FiHeart,
  FiShare2,
  FiTag,
  FiImage,
  FiX,
  FiCheck,
  FiSearch,
  FiAlertCircle,
  FiRefreshCw,
  FiMoreVertical,
  FiExternalLink,
  FiUploadCloud,
  FiCalendar,
  FiEye,
  FiLayers,
  FiVideo,
} from "react-icons/fi";
import { postsApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";
import { validatePostMedia, isVideoFile, ALLOWED_MEDIA_ACCEPT } from "../../utils/postMediaFile";

const VIS = {
  PUBLIC: "PUBLIC",
  SUBSCRIBERS: "SUBSCRIBERS",
};

const formatRelativeTime = (isoString) => {
  if (!isoString) return "Recently";
  const date = new Date(isoString);
  const now = new Date();
  const diffInSeconds = Math.floor((now - date) / 1000);
  if (diffInSeconds < 60) return "Just now";
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const copyToClipboard = async (text) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(el);
  return ok;
};

function CreatorPosts() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, token } = useSelector((state) => state.auth);

  // Data states
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("ALL"); // ALL | PUBLIC | SUBSCRIBERS

  // Create Post Modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState(VIS.PUBLIC);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Post Actions states
  const [editingTagsFor, setEditingTagsFor] = useState(null); // post object being re-tagged
  const [tagDraft, setTagDraft] = useState("");
  const [tagSaving, setTagSaving] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState(null);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState(null);
  const [openMenuPostId, setOpenMenuPostId] = useState(null);
  const [actionBusyPostId, setActionBusyPostId] = useState(null);

  // Close open dropdown menu on click outside
  useEffect(() => {
    const handleDocumentClick = () => setOpenMenuPostId(null);
    document.addEventListener("click", handleDocumentClick);
    return () => document.removeEventListener("click", handleDocumentClick);
  }, []);

  // Image preview lifecycle for Create modal
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Load creator's posts
  const loadPosts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await postsApi.mine(token, { limit: 50 });
      setPosts(data?.data?.posts || []);
    } catch (err) {
      const msg = err.response?.data?.message || "Couldn't load your posts. Please try again.";
      setError(msg);
      dispatch(toastShown({ type: "error", message: msg }));
    } finally {
      setLoading(false);
    }
  }, [token, dispatch]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  // Handle media file selection
  const handleFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    if (f) {
      const validationError = validatePostMedia(f);
      if (validationError) {
        dispatch(toastShown({ type: "error", message: validationError }));
        return;
      }
      console.log("[CreatorPosts File Selected]", {
        name: f.name,
        type: f.type,
        size: `${(f.size / (1024 * 1024)).toFixed(2)} MB`,
        isVideo: isVideoFile(f),
      });
    }
    setFile(f);
    if (e.target) e.target.value = "";
  };

  // Reset Create Post Form
  const resetCreateForm = () => {
    setCaption("");
    setTags("");
    setFile(null);
    setPreview(null);
    setVisibility(VIS.PUBLIC);
    setIsCreateOpen(false);
  };

  // Submit Create Post
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!caption.trim() && !file) {
      dispatch(toastShown({ type: "error", message: "Please provide either a caption, photo, or video." }));
      return;
    }

    setSubmitting(true);
    try {
      if (file) {
        console.log("[CreatorPosts Upload] Sending payload:", {
          fileName: file.name,
          fileType: file.type || "unknown",
          fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
          endpoint: "/posts",
        });
      }

      const res = await postsApi.create(token, {
        caption: caption.trim(),
        visibility,
        tags,
        media: file,
        file: file,
      });

      console.log("[CreatorPosts Upload] Success:", {
        status: res.status,
        postId: res.data?.data?.id,
        mediaType: res.data?.data?.mediaType,
      });

      const isVideo = file && isVideoFile(file);
      resetCreateForm();
      dispatch(
        toastShown({
          type: "success",
          message: isVideo ? "Video post published successfully!" : "Post published successfully!",
        })
      );
      await loadPosts();
    } catch (err) {
      console.error("[CreatorPosts Upload] Error:", {
        status: err.response?.status,
        message: err.response?.data?.message || err.message,
        endpoint: "/posts",
      });
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || err.message || "Could not publish post.",
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Visibility between Public and Subscribers-only
  const toggleVisibility = async (post) => {
    const next = post.visibility === VIS.SUBSCRIBERS ? VIS.PUBLIC : VIS.SUBSCRIBERS;
    setTogglingVisibilityId(post.id);
    setOpenMenuPostId(null);
    try {
      const { data } = await postsApi.setVisibility(token, post.id, next);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? data.data : p)));
      dispatch(
        toastShown({
          type: "success",
          message: `Post audience updated to ${next === VIS.PUBLIC ? "Public" : "Subscribers Only"}.`,
        })
      );
    } catch {
      dispatch(toastShown({ type: "error", message: "Could not update audience." }));
    } finally {
      setTogglingVisibilityId(null);
    }
  };

  // Save updated tags
  const handleSaveTags = async (post) => {
    setTagSaving(true);
    try {
      const { data } = await postsApi.setTags(token, post.id, tagDraft);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? data.data : p)));
      setEditingTagsFor(null);
      setTagDraft("");
      dispatch(toastShown({ type: "success", message: "Tags updated." }));
    } catch (err) {
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Could not update tags.",
        })
      );
    } finally {
      setTagSaving(false);
    }
  };

  // Delete post
  const handleDeletePost = async (post) => {
    setDeletingPostId(post.id);
    try {
      await postsApi.remove(token, post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setConfirmDeletePost(null);
      dispatch(toastShown({ type: "success", message: "Post deleted successfully." }));
    } catch {
      dispatch(toastShown({ type: "error", message: "Could not delete post." }));
    } finally {
      setDeletingPostId(null);
    }
  };

  // Like / Unlike toggle
  const handleToggleLike = async (post) => {
    if (actionBusyPostId === post.id) return;
    const wasLiked = post.likedByMe;

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              likedByMe: !wasLiked,
              likeCount: Math.max(0, (p.likeCount || 0) + (wasLiked ? -1 : 1)),
            }
          : p
      )
    );

    setActionBusyPostId(post.id);
    try {
      const { data } = wasLiked
        ? await postsApi.unlike(token, post.id)
        : await postsApi.like(token, post.id);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, ...data.data } : p)));
    } catch {
      // Revert optimistic update
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                likedByMe: wasLiked,
                likeCount: post.likeCount || 0,
              }
            : p
        )
      );
      dispatch(toastShown({ type: "error", message: "Couldn't update like status." }));
    } finally {
      setActionBusyPostId(null);
    }
  };

  // Share post
  const handleShare = async (post) => {
    const url = `${window.location.origin}/posts/${post.id}`;
    const title = post.caption ? `${post.caption.slice(0, 50)}...` : "Fappy Post";

    try {
      let channel = "LINK";
      if (navigator.share) {
        await navigator.share({ title, text: post.caption || "Check out this post on Fappy", url });
        channel = "NATIVE";
      } else {
        const copied = await copyToClipboard(url);
        if (!copied) throw new Error("copy-failed");
        dispatch(toastShown({ type: "success", message: "Link copied to clipboard!" }));
      }
      const { data } = await postsApi.share(token, post.id, channel);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, ...data.data } : p)));
    } catch (err) {
      if (err?.name !== "AbortError") {
        dispatch(toastShown({ type: "error", message: `Share link: ${url}` }));
      }
    }
  };

  // Filtered posts calculation
  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      // Audience filter
      if (audienceFilter === "PUBLIC" && p.visibility !== VIS.PUBLIC) return false;
      if (audienceFilter === "SUBSCRIBERS" && p.visibility !== VIS.SUBSCRIBERS) return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const captionMatch = p.caption?.toLowerCase().includes(q);
        const tagMatch = p.tags?.some((t) => t.toLowerCase().includes(q));
        if (!captionMatch && !tagMatch) return false;
      }

      return true;
    });
  }, [posts, audienceFilter, searchQuery]);

  // Aggregate stats
  const totalPostsCount = posts.length;
  const publicPostsCount = useMemo(
    () => posts.filter((p) => p.visibility === VIS.PUBLIC).length,
    [posts]
  );
  const subscriberPostsCount = useMemo(
    () => posts.filter((p) => p.visibility === VIS.SUBSCRIBERS).length,
    [posts]
  );
  const totalLikesCount = useMemo(
    () => posts.reduce((sum, p) => sum + (p.likeCount || 0), 0),
    [posts]
  );

  const creatorAvatar =
    user?.avatarUrl ||
    user?.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || "Creator")}&background=7c3aed&color=fff`;

  return (
    <div className="w-full min-h-[calc(100vh-64px)] bg-[var(--bg-primary)] py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* 1. Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold tracking-wider uppercase text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full">
                Content Studio
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Your Posts
            </h1>
            <p className="text-sm text-[var(--muted-text)] mt-1 max-w-xl leading-relaxed">
              Publish updates, manage subscriber-exclusive media, and monitor your engagement.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-500/20 active:scale-95 transition-all cursor-pointer self-start sm:self-auto shrink-0"
          >
            <FiPlus className="w-4 h-4 stroke-[2.5]" />
            <span>Create Post</span>
          </button>
        </div>

        {/* 2. Overview Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
            <span className="text-xs font-medium text-[var(--muted-text)] uppercase tracking-wide">
              Total Posts
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[var(--text-primary)]">
                {totalPostsCount}
              </span>
            </div>
          </div>

          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
            <span className="text-xs font-medium text-[var(--muted-text)] uppercase tracking-wide">
              Public Posts
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {publicPostsCount}
              </span>
            </div>
          </div>

          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
            <span className="text-xs font-medium text-[var(--muted-text)] uppercase tracking-wide">
              Subscribers Only
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {subscriberPostsCount}
              </span>
            </div>
          </div>

          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-4 shadow-xs">
            <span className="text-xs font-medium text-[var(--muted-text)] uppercase tracking-wide">
              Total Likes
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-rose-500">
                {totalLikesCount}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Search and Filter Bar */}
        <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-3 sm:p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Audience Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-[var(--surface-soft)] rounded-xl self-start md:self-auto overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setAudienceFilter("ALL")}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                audienceFilter === "ALL"
                  ? "bg-[var(--surface-main)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              All ({totalPostsCount})
            </button>
            <button
              type="button"
              onClick={() => setAudienceFilter("PUBLIC")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                audienceFilter === "PUBLIC"
                  ? "bg-[var(--surface-main)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              <FiGlobe className="w-3.5 h-3.5" />
              Public ({publicPostsCount})
            </button>
            <button
              type="button"
              onClick={() => setAudienceFilter("SUBSCRIBERS")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                audienceFilter === "SUBSCRIBERS"
                  ? "bg-[var(--surface-main)] text-purple-600 dark:text-purple-400 shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              <FiLock className="w-3.5 h-3.5" />
              Subscribers ({subscriberPostsCount})
            </button>
          </div>

          {/* Search box */}
          <div className="relative w-full md:w-72">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by caption or #tag..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)] hover:text-[var(--text-primary)] p-0.5"
                aria-label="Clear search"
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 4. Posts Feed Area */}
        {loading ? (
          /* Loading Skeletons */
          <div className="space-y-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="w-full bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs animate-pulse space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[var(--surface-soft)]" />
                    <div className="space-y-1.5">
                      <div className="w-32 h-3.5 bg-[var(--surface-soft)] rounded-md" />
                      <div className="w-20 h-2.5 bg-[var(--surface-soft)] rounded-md" />
                    </div>
                  </div>
                  <div className="w-24 h-6 bg-[var(--surface-soft)] rounded-full" />
                </div>
                <div className="space-y-2">
                  <div className="w-full h-3.5 bg-[var(--surface-soft)] rounded-md" />
                  <div className="w-3/4 h-3.5 bg-[var(--surface-soft)] rounded-md" />
                </div>
                <div className="w-full h-52 bg-[var(--surface-soft)] rounded-xl" />
                <div className="flex items-center justify-between pt-2">
                  <div className="flex gap-4">
                    <div className="w-16 h-7 bg-[var(--surface-soft)] rounded-lg" />
                    <div className="w-16 h-7 bg-[var(--surface-soft)] rounded-lg" />
                  </div>
                  <div className="w-20 h-7 bg-[var(--surface-soft)] rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="bg-[var(--surface-main)] border border-rose-500/20 rounded-2xl p-8 text-center shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto mb-3">
              <FiAlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Failed to load posts
            </h3>
            <p className="text-sm text-[var(--muted-text)] mt-1 mb-5 max-w-md mx-auto">
              {error}
            </p>
            <button
              type="button"
              onClick={loadPosts}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 transition cursor-pointer"
            >
              <FiRefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          </div>
        ) : filteredPosts.length === 0 ? (
          /* Empty State */
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-10 sm:p-14 text-center shadow-xs">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-purple-500/10 to-indigo-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto mb-4 border border-purple-500/20 shadow-xs">
              <FiLayers className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
              {searchQuery || audienceFilter !== "ALL"
                ? "No matching posts found"
                : "No posts published yet"}
            </h3>
            <p className="text-sm text-[var(--muted-text)] mt-2 mb-6 max-w-md mx-auto leading-relaxed">
              {searchQuery || audienceFilter !== "ALL"
                ? "Try clearing your search query or selecting a different audience filter."
                : "Share behind-the-scenes content, photos, or updates with your community and subscribers."}
            </p>
            {searchQuery || audienceFilter !== "ALL" ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setAudienceFilter("ALL");
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-[var(--text-primary)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] border border-[var(--border-main)] transition cursor-pointer"
              >
                Clear Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-500/20 active:scale-95 transition-all cursor-pointer"
              >
                <FiPlus className="w-4 h-4 stroke-[2.5]" />
                <span>Create your first post</span>
              </button>
            )}
          </div>
        ) : (
          /* Posts List */
          <div className="space-y-5">
            {filteredPosts.map((post) => {
              const isSubscribersOnly = post.visibility === VIS.SUBSCRIBERS;
              const isMenuOpen = openMenuPostId === post.id;
              const isDeleting = deletingPostId === post.id;
              const isToggling = togglingVisibilityId === post.id;
              const postCreatorName = post.creator?.name || user?.name || "Creator";
              const postCreatorAvatar =
                post.creator?.avatarUrl ||
                creatorAvatar;

              return (
                <article
                  key={post.id}
                  className="w-full bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 sm:p-6 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={postCreatorAvatar}
                        alt={postCreatorName}
                        className="w-10 h-10 rounded-full object-cover border border-[var(--border-main)] shrink-0 bg-[var(--surface-soft)]"
                        onError={(e) => {
                          e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            postCreatorName
                          )}&background=7c3aed&color=fff`;
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {postCreatorName}
                          </h4>
                          <span className="text-xs text-[var(--muted-text)] font-medium">
                            @{user?.username || postCreatorName.toLowerCase().replace(/\s+/g, "")}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] mt-0.5">
                          <FiCalendar className="w-3 h-3" />
                          <span title={new Date(post.createdAt).toLocaleString()}>
                            {formatRelativeTime(post.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right side: Visibility badge & Actions menu */}
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Audience Badge */}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          isSubscribersOnly
                            ? "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                        }`}
                        title={
                          isSubscribersOnly
                            ? "Visible to paying subscribers only"
                            : "Visible to all visitors"
                        }
                      >
                        {isSubscribersOnly ? (
                          <>
                            <FiLock className="w-3 h-3" />
                            <span>Subscribers Only</span>
                          </>
                        ) : (
                          <>
                            <FiGlobe className="w-3 h-3" />
                            <span>Public</span>
                          </>
                        )}
                      </span>

                      {/* Dropdown Menu */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuPostId(isMenuOpen ? null : post.id);
                          }}
                          className="p-1.5 rounded-lg text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                          aria-label="More options"
                        >
                          <FiMoreVertical className="w-4 h-4" />
                        </button>

                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-[var(--surface-main)] border border-[var(--border-main)] shadow-xl z-20 py-1.5 text-xs sm:text-sm animate-fade-in"
                          >
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => toggleVisibility(post)}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer disabled:opacity-50"
                            >
                              {isSubscribersOnly ? (
                                <>
                                  <FiGlobe className="w-4 h-4 text-emerald-500" />
                                  <span>Make Public</span>
                                </>
                              ) : (
                                <>
                                  <FiLock className="w-4 h-4 text-purple-500" />
                                  <span>Make Subscribers Only</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingTagsFor(post);
                                setTagDraft((post.tags || []).join(", "));
                                setOpenMenuPostId(null);
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                            >
                              <FiTag className="w-4 h-4 text-indigo-500" />
                              <span>Edit Tags</span>
                            </button>

                            <Link
                              to={`/posts/${post.id}`}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer no-underline"
                            >
                              <FiExternalLink className="w-4 h-4 text-sky-500" />
                              <span>View Public Post</span>
                            </Link>

                            <div className="h-px bg-[var(--border-main)] my-1" />

                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                setConfirmDeletePost(post);
                                setOpenMenuPostId(null);
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                            >
                              <FiTrash2 className="w-4 h-4" />
                              <span>Delete Post</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Post Caption */}
                  {post.caption && (
                    <p className="text-sm sm:text-base text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap mb-4 break-words font-normal">
                      {post.caption}
                    </p>
                  )}

                  {/* Post Media: Consistent aspect ratio & object-fit */}
                  {post.mediaUrl && (
                    <div className="mb-4 overflow-hidden rounded-xl border border-[var(--border-main)] bg-black/5 dark:bg-black/40 flex items-center justify-center max-h-[480px]">
                      {post.mediaType === "VIDEO" || /\.(mp4|webm|mov)(\?.*)?$/i.test(post.mediaUrl) ? (
                        <video
                          src={post.mediaUrl.includes("/uploads/") ? `/api/v1${post.mediaUrl.substring(post.mediaUrl.indexOf("/uploads/"))}` : post.mediaUrl}
                          controls
                          className="w-full h-auto max-h-[480px] object-contain rounded-xl"
                        />
                      ) : (
                        <img
                          src={post.mediaUrl.includes("/uploads/") ? `/api/v1${post.mediaUrl.substring(post.mediaUrl.indexOf("/uploads/"))}` : post.mediaUrl}
                          alt="Post media"
                          className="w-full h-auto max-h-[480px] object-cover rounded-xl"
                          loading="lazy"
                          onError={(e) => {
                            if (!e.target.dataset.retried && post.mediaUrl.includes("/uploads/")) {
                              e.target.dataset.retried = "true";
                              e.target.src = post.mediaUrl.substring(post.mediaUrl.indexOf("/uploads/"));
                            }
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Tags Display */}
                  <div className="flex items-center gap-1.5 flex-wrap mb-4">
                    {post.tags && post.tags.length > 0 ? (
                      post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--muted-text)] hover:text-[var(--text-primary)] transition"
                        >
                          #{tag}
                        </span>
                      ))
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTagsFor(post);
                        setTagDraft((post.tags || []).join(", "));
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline px-1.5 py-1 cursor-pointer"
                    >
                      <FiTag className="w-3 h-3" />
                      {post.tags?.length ? "Edit tags" : "Add tags"}
                    </button>
                  </div>

                  {/* Footer / Engagement Row */}
                  <div className="flex items-center justify-between pt-3 border-t border-[var(--border-main)]">
                    <div className="flex items-center gap-3 sm:gap-4">
                      {/* Like button */}
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post)}
                        disabled={actionBusyPostId === post.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                          post.likedByMe
                            ? "text-rose-500 bg-rose-500/10 hover:bg-rose-500/20"
                            : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
                        }`}
                        title={post.likedByMe ? "Unlike" : "Like"}
                      >
                        <FiHeart
                          className={`w-4 h-4 ${post.likedByMe ? "fill-rose-500 text-rose-500" : ""}`}
                        />
                        <span>{post.likeCount || 0}</span>
                      </button>

                      {/* Share button */}
                      <button
                        type="button"
                        onClick={() => handleShare(post)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                        title="Share post link"
                      >
                        <FiShare2 className="w-4 h-4" />
                        <span>{post.shareCount || 0}</span>
                      </button>
                    </div>

                    <Link
                      to={`/posts/${post.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-purple-600 dark:hover:text-purple-400 hover:bg-[var(--surface-soft)] transition no-underline"
                    >
                      <FiEye className="w-4 h-4" />
                      <span>View</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Create Post Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={resetCreateForm}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full max-w-xl rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                  Create New Post
                </h3>
                <p className="text-xs text-[var(--muted-text)] mt-0.5">
                  Publish to your profile and feed
                </p>
              </div>
              <button
                type="button"
                onClick={resetCreateForm}
                className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                aria-label="Close modal"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Creator identity row with audience selector */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                <div className="flex items-center gap-2.5">
                  <img
                    src={creatorAvatar}
                    alt={user?.name || "Creator"}
                    className="w-9 h-9 rounded-full object-cover border border-[var(--border-main)]"
                    onError={(e) => {
                      e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        user?.name || "Creator"
                      )}&background=7c3aed&color=fff`;
                    }}
                  />
                  <div>
                    <h5 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                      {user?.name || "Creator"}
                    </h5>
                    <span className="text-xs text-[var(--muted-text)]">
                      @{user?.username || "creator"}
                    </span>
                  </div>
                </div>

                {/* Audience Selector toggle */}
                <div className="flex items-center bg-[var(--surface-main)] p-1 rounded-xl border border-[var(--border-main)]">
                  <button
                    type="button"
                    onClick={() => setVisibility(VIS.PUBLIC)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      visibility === VIS.PUBLIC
                        ? "bg-purple-600 text-white shadow-xs"
                        : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <FiGlobe className="w-3 h-3" />
                    <span>Public</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility(VIS.SUBSCRIBERS)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      visibility === VIS.SUBSCRIBERS
                        ? "bg-purple-600 text-white shadow-xs"
                        : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <FiLock className="w-3 h-3" />
                    <span>Subscribers</span>
                  </button>
                </div>
              </div>

              {/* Caption Textarea */}
              <div className="space-y-1">
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Share an update, exclusive thought, or story with your audience..."
                  maxLength={2000}
                  rows={4}
                  className="w-full p-3.5 text-sm rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 resize-y transition"
                />
                <div className="flex justify-end text-xs text-[var(--muted-text)]">
                  {caption.length} / 2000
                </div>
              </div>

              {/* Media Preview / Upload Area */}
              {preview ? (
                <div className="relative rounded-xl border border-[var(--border-main)] overflow-hidden bg-black/20">
                  {isVideoFile(file) ? (
                    <div className="relative w-full bg-black flex flex-col items-center justify-center">
                      <video
                        src={preview}
                        controls
                        playsInline
                        className="w-full max-h-60 object-contain"
                      />
                      <div className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-600/90 text-white backdrop-blur-xs flex items-center gap-1 shadow-md pointer-events-none">
                        <FiVideo className="w-3.5 h-3.5" />
                        <span>LOCAL VIDEO</span>
                        {file && (
                          <span className="opacity-90 font-mono text-[9px]">
                            • {(file.size / (1024 * 1024)).toFixed(1)} MB
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <img
                      src={preview}
                      alt="Preview"
                      className="w-full max-h-56 object-cover"
                    />
                  )}
                  <div className="absolute top-2 right-2 flex items-center gap-2 z-10">
                    <label className="p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80 transition cursor-pointer text-xs font-medium">
                      Change
                      <input
                        type="file"
                        accept={ALLOWED_MEDIA_ACCEPT}
                        onChange={handleFileChange}
                        hidden
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);
                        setPreview(null);
                      }}
                      className="p-1.5 rounded-lg bg-black/60 text-white hover:bg-rose-600 transition cursor-pointer"
                      title="Remove media"
                    >
                      <FiX className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-[var(--border-main)] hover:border-purple-500/50 rounded-xl bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)]/50 transition cursor-pointer group"
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const dropped = e.dataTransfer?.files?.[0];
                    if (dropped) {
                      const validationError = validatePostMedia(dropped);
                      if (validationError) {
                        dispatch(toastShown({ type: "error", message: validationError }));
                        return;
                      }
                      setFile(dropped);
                    }
                  }}
                >
                  <FiUploadCloud className="w-7 h-7 text-[var(--muted-text)] group-hover:text-purple-600 dark:group-hover:text-purple-400 transition" />
                  <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] mt-2">
                    Click or drag & drop to upload media
                  </span>
                  <span className="text-xs text-[var(--muted-text)] mt-0.5">
                    Photos (JPEG, PNG, WebP) or Videos (MP4, WebM, MOV) up to 100MB
                  </span>
                  <input
                    type="file"
                    accept={ALLOWED_MEDIA_ACCEPT}
                    onChange={handleFileChange}
                    hidden
                  />
                </label>
              )}

              {/* Tags Input */}
              <div>
                <label className="block text-xs font-semibold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
                  Tags (Optional)
                </label>
                <div className="relative">
                  <FiTag className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="e.g. lifestyle, workout, backstage (comma-separated)"
                    maxLength={400}
                    className="w-full pl-10 pr-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-main)]">
                <button
                  type="button"
                  onClick={resetCreateForm}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-500/20 active:scale-95 transition disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <span>Publish Post</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Edit Tags Modal */}
      {editingTagsFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setEditingTagsFor(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Edit Tags
              </h3>
              <button
                type="button"
                onClick={() => setEditingTagsFor(null)}
                className="p-1 rounded-lg text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--muted-text)]">
              Enter tags separated by commas. These make your content discoverable in explore & search.
            </p>

            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="e.g. music, acoustic, studio"
              maxLength={400}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
              autoFocus
            />

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingTagsFor(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={tagSaving}
                onClick={() => handleSaveTags(editingTagsFor)}
                className="px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 transition cursor-pointer disabled:opacity-50"
              >
                {tagSaving ? "Saving..." : "Save Tags"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Delete Confirmation Modal */}
      {confirmDeletePost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setConfirmDeletePost(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-5 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
              <FiTrash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Delete Post?
              </h3>
              <p className="text-xs text-[var(--muted-text)] mt-1.5 leading-relaxed">
                Are you sure you want to delete this post? This action is permanent and cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePost(null)}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPostId === confirmDeletePost.id}
                onClick={() => handleDeletePost(confirmDeletePost)}
                className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                {deletingPostId === confirmDeletePost.id ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CreatorPosts;
