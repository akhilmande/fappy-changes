import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FiHeart,
  FiMessageCircle,
  FiShare2,
  FiBookmark,
  FiMoreHorizontal,
  FiLock,
  FiCheck,
  FiCopy,
  FiUser,
  FiDollarSign,
  FiImage,
  FiRadio,
  FiPlay,
  FiTrash2,
} from "react-icons/fi";
import { IoSparkles } from "react-icons/io5";
import { postsApi, subscriptionApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";
import CreatorSubscriptionModal from "../subscription/CreatorSubscriptionModal";
import DeletePostModal from "../posts/DeletePostModal";

const formatTimeAgo = (isoDate) => {
  if (!isoDate) return "Recently";
  const secs = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 604800) return `${Math.floor(secs / 86400)}d ago`;
  return new Date(isoDate).toLocaleDateString();
};

function HomePostCard({
  post,
  creatorStatus,
  onLikeChange,
  onShareClick,
  onTipClick,
  isBookmarked = false,
  onBookmarkToggle,
  onTagClick,
  onDelete,
}) {
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);

  const navigate = useNavigate();
  const [liked, setLiked] = useState(post.likedByMe ?? false);
  const [likeCount, setLikeCount] = useState(post.likeCount ?? 0);
  const [likePending, setLikePending] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentsList, setCommentsList] = useState([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentCount, setCommentCount] = useState(
    post.commentCount ?? post.commentsCount ?? post.comments ?? 0
  );
  const [commentInput, setCommentInput] = useState("");

  // VIP Subscription state
  const [showSubModal, setShowSubModal] = useState(false);
  const [checkingSub, setCheckingSub] = useState(false);
  const [creatorSub, setCreatorSub] = useState(null);
  const [isUnlockedLocally, setIsUnlockedLocally] = useState(false);
  const [freshPost, setFreshPost] = useState(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);

  const moreMenuRef = useRef(null);

  const currentPost = freshPost || post;

  useEffect(() => {
    setLiked(currentPost.likedByMe ?? false);
    setLikeCount(currentPost.likeCount ?? 0);
    if (!commentsLoaded) {
      setCommentCount(
        currentPost.commentCount ?? currentPost.commentsCount ?? currentPost.comments ?? 0
      );
    }
  }, [
    currentPost.likedByMe,
    currentPost.likeCount,
    currentPost.commentCount,
    currentPost.commentsCount,
    currentPost.comments,
    commentsLoaded,
  ]);

  // Click outside to close more menu
  useEffect(() => {
    if (!showMoreMenu) return;
    const handleClickOutside = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showMoreMenu]);

  const creator = currentPost.creator || {};
  const creatorId = creator.id || currentPost.creatorId;
  const creatorName = creator.name || currentPost.authorName || "Creator";
  const creatorHandle = `@${creatorName.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  const avatar =
    creator.avatarUrl ||
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(creatorName)}&background=7c3aed&color=fff&size=96`;

  const isOwnPost = Boolean(user?.id && creatorId && user.id === creatorId);
  const isPostLocked = !isUnlockedLocally && (currentPost.locked || currentPost.isLocked);

  const handleUnlockVIP = async () => {
    if (!token || !user) {
      dispatch(toastShown({ type: "info", message: "Please log in to unlock VIP content." }));
      navigate("/login");
      return;
    }

    // Creator viewing their own locked post
    if (isOwnPost) {
      dispatch(
        toastShown({
          type: "warning",
          message: "You are the creator of this post. Creators cannot subscribe to their own content.",
        })
      );
      try {
        const res = await postsApi.get(token, currentPost.id);
        if (res.data?.data) {
          setFreshPost(res.data.data);
          if (onLikeChange) onLikeChange(currentPost.id, res.data.data);
          setIsUnlockedLocally(true);
        }
      } catch {}
      return;
    }

    // Check if already subscribed to this creator
    setCheckingSub(true);
    try {
      const { data } = await subscriptionApi.statusForCreator(token, creatorId);
      if (data?.data?.isActive) {
        dispatch(
          toastShown({
            type: "success",
            message: "Active VIP Pass detected! Unlocking content...",
          })
        );
        const res = await postsApi.get(token, currentPost.id);
        if (res.data?.data) {
          setFreshPost(res.data.data);
          if (onLikeChange) onLikeChange(currentPost.id, res.data.data);
        }
        setIsUnlockedLocally(true);
        setCheckingSub(false);
        return;
      }
      setCreatorSub(data?.data || null);
    } catch {
      // Proceed to open modal if status query fails
    } finally {
      setCheckingSub(false);
    }

    setShowSubModal(true);
  };

  // Detect video from post, vault, or mediaUrl
  const storedVideos = (() => {
    try {
      return JSON.parse(
        localStorage.getItem("fappy_post_videos") ||
        localStorage.getItem("zenvio_post_videos") ||
        "{}"
      );
    } catch {
      return {};
    }
  })();

  const vaultVideo = storedVideos[post.id] || post.selectedVaultVideo;

  const resolveMediaUrl = (url) => {
    if (!url) return null;
    if (url.includes("/uploads/")) {
      const uploadPath = url.substring(url.indexOf("/uploads/"));
      return `/api/v1${uploadPath}`;
    }
    return url;
  };

  const resolvedMediaUrl = resolveMediaUrl(post.mediaUrl);

  const isPostVideo =
    post.mediaType === "VIDEO" ||
    Boolean(post.videoUrl) ||
    Boolean(vaultVideo?.videoUrl) ||
    Boolean(resolvedMediaUrl && /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(resolvedMediaUrl));

  const videoUrl =
    post.videoUrl ||
    vaultVideo?.videoUrl ||
    (isPostVideo ? resolvedMediaUrl : null) ||
    (post.hasPlayBtn && (post.id === "fappy-post-1" || post.id === "zenvio-post-1" || post.badgeTitle === "BEHIND THE SCENE")
      ? "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
      : null);

  const posterUrl =
    post.thumbnailUrl ||
    vaultVideo?.thumbnail ||
    (!isPostVideo ? resolvedMediaUrl : undefined);

  const isVideo = Boolean(videoUrl);

  const handleLike = async () => {
    if (!token) {
      dispatch(toastShown({ type: "info", message: "Please log in to like posts." }));
      return;
    }
    if (likePending) return;

    const nextLiked = !liked;
    const nextCount = nextLiked ? likeCount + 1 : Math.max(0, likeCount - 1);

    // Optimistic update
    setLiked(nextLiked);
    setLikeCount(nextCount);
    setLikePending(true);

    try {
      if (nextLiked) {
        const res = await postsApi.like(token, post.id);
        if (res.data?.data) {
          setLikeCount(res.data.data.likeCount);
          setLiked(res.data.data.likedByMe ?? true);
          if (onLikeChange) onLikeChange(post.id, res.data.data);
        }
      } else {
        const res = await postsApi.unlike(token, post.id);
        if (res.data?.data) {
          setLikeCount(res.data.data.likeCount);
          setLiked(res.data.data.likedByMe ?? false);
          if (onLikeChange) onLikeChange(post.id, res.data.data);
        }
      }
    } catch {
      // Revert on error
      setLiked(!nextLiked);
      setLikeCount(likeCount);
    } finally {
      setLikePending(false);
    }
  };

  const fetchComments = async () => {
    if (!token || !currentPost.id) return;
    setLoadingComments(true);
    try {
      const res = await postsApi.comments(token, currentPost.id);
      const data = res.data?.data;
      const rawList = Array.isArray(data) ? data : data?.comments || [];
      const formatted = rawList.map((c) => ({
        id: c.id,
        name: c.user?.name || "Viewer",
        handle: c.user?.name ? `@${c.user.name.toLowerCase().replace(/[^a-z0-9]/g, "")}` : "",
        avatarUrl: c.user?.avatarUrl,
        text: c.text || c.content || "",
        time: formatTimeAgo(c.createdAt),
        createdAt: c.createdAt,
        userId: c.userId,
      }));
      setCommentsList(formatted);
      setCommentCount(data?.total ?? formatted.length);
      setCommentsLoaded(true);
    } catch (err) {
      console.error("Failed to load comments:", err);
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Failed to load comments",
        })
      );
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleComments = () => {
    const next = !showComments;
    setShowComments(next);
    if (next && !commentsLoaded) {
      fetchComments();
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    const trimmed = commentInput.trim();
    if (!trimmed || commentSubmitting) return;

    if (!token) {
      dispatch(toastShown({ type: "error", message: "Please log in to leave a comment" }));
      return;
    }

    setCommentSubmitting(true);
    try {
      const res = await postsApi.addComment(token, currentPost.id, trimmed);
      const saved = res.data?.data;
      if (!saved) throw new Error("Failed to save comment");

      const newComment = {
        id: saved.id,
        name: saved.user?.name || user?.name || "You",
        handle: `@${(saved.user?.name || user?.name || "you").toLowerCase().replace(/[^a-z0-9]/g, "")}`,
        avatarUrl: saved.user?.avatarUrl || user?.avatarUrl,
        text: saved.text || saved.content || trimmed,
        time: "just now",
        createdAt: saved.createdAt,
        userId: saved.userId,
      };

      setCommentsList((prev) => {
        if (prev.some((c) => c.id === newComment.id)) return prev;
        return [newComment, ...prev];
      });
      setCommentCount((prev) => saved.commentCount ?? prev + 1);
      setCommentsLoaded(true);
      setCommentInput("");
      dispatch(toastShown({ type: "success", message: "Comment added!" }));
    } catch (err) {
      console.error("Error adding comment:", err);
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Failed to post comment. Please try again.",
        })
      );
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!token) return;
    try {
      await postsApi.deleteComment(token, currentPost.id, commentId);
      setCommentsList((prev) => prev.filter((c) => c.id !== commentId));
      setCommentCount((prev) => Math.max(0, prev - 1));
      dispatch(toastShown({ type: "success", message: "Comment deleted" }));
    } catch (err) {
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Failed to delete comment",
        })
      );
    }
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/posts/${post.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      dispatch(toastShown({ type: "success", message: "Post link copied to clipboard!" }));
    }
    setShowMoreMenu(false);
  };

  const canDeleteOwnPost = isOwnPost && user?.role?.toLowerCase() === "creator";

  const handleDeletePost = async () => {
    if (!token || deletingPost) return;
    setDeletingPost(true);
    try {
      await postsApi.remove(token, currentPost.id);
      setConfirmDeleteOpen(false);
      setIsDeleted(true);
      onDelete?.(currentPost.id);
      dispatch(toastShown({ type: "success", message: "Post deleted" }));
    } catch (err) {
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Could not delete post.",
        })
      );
    } finally {
      setDeletingPost(false);
    }
  };

  if (isDeleted) return null;

  // Render clickable hashtags
  const renderCaption = (text) => {
    if (!text) return null;
    const parts = text.split(/(#[a-zA-Z0-9_-]+)/g);
    return parts.map((part, i) => {
      if (part.startsWith("#")) {
        const tag = part.slice(1);
        return (
          <span
            key={i}
            onClick={() => onTagClick && onTagClick(tag)}
            className="text-purple-400 font-semibold hover:underline cursor-pointer"
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };

  return (
    <article className="w-full max-w-full overflow-hidden box-border rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-purple-500/30 transition-all duration-200">
      {/* 1. Post Header */}
      <div className="w-full flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={creatorId ? `/creators/${creatorId}` : "#"}
            className="shrink-0 group block"
          >
            <div className="relative">
              <img
                src={avatar}
                alt={creatorName}
                className="w-11 h-11 rounded-full object-cover ring-2 ring-purple-500/30 group-hover:ring-purple-500 transition"
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(creatorName)}&background=7c3aed&color=fff`;
                }}
              />
              {creatorStatus === "streaming" ? (
                <span
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-red-500 border-2 border-[var(--surface-main)] animate-pulse"
                  title="Streaming Live"
                />
              ) : creatorStatus && creatorStatus !== "offline" ? (
                <span
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)]"
                  title="Online"
                />
              ) : null}
            </div>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                to={creatorId ? `/creators/${creatorId}` : "#"}
                className="font-bold text-sm text-[var(--text-primary)] hover:text-purple-400 transition truncate"
              >
                {creatorName}
              </Link>

              {/* Verification Badge */}
              <span
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-[10px] shadow-xs"
                title="Verified Creator"
              >
                <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
              </span>

              {post.visibility === "SUBSCRIBERS" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  EXCLUSIVE
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)]">
              <span>{creatorHandle}</span>
              <span>•</span>
              <span>{formatTimeAgo(post.createdAt)}</span>
            </div>
          </div>
        </div>

        {/* More Menu (•••) */}
        <div className="relative shrink-0" ref={moreMenuRef}>
          <button
            type="button"
            onClick={() => setShowMoreMenu((prev) => !prev)}
            className="p-2 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
            aria-label="More options"
          >
            <FiMoreHorizontal className="w-5 h-5" />
          </button>

          {showMoreMenu && (
            <div className="absolute right-0 top-full mt-1 w-48 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-xl p-1.5 z-30 animate-fade-in flex flex-col gap-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition cursor-pointer"
              >
                <FiCopy className="w-3.5 h-3.5 text-purple-400" />
                <span>Copy Post Link</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  if (onShareClick) onShareClick(post);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition cursor-pointer"
              >
                <FiShare2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Share Post</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  if (onBookmarkToggle) onBookmarkToggle(post.id);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition cursor-pointer"
              >
                <FiBookmark className="w-3.5 h-3.5 text-amber-400" />
                <span>{isBookmarked ? "Remove Bookmark" : "Save Bookmark"}</span>
              </button>

              {creatorId && (
                <Link
                  to={`/creators/${creatorId}`}
                  onClick={() => setShowMoreMenu(false)}
                  className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition no-underline"
                >
                  <FiUser className="w-3.5 h-3.5 text-pink-400" />
                  <span>View Profile</span>
                </Link>
              )}

              {canDeleteOwnPost && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    setConfirmDeleteOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-red-500 hover:bg-red-500/10 flex items-center gap-2 transition cursor-pointer"
                >
                  <FiTrash2 className="w-3.5 h-3.5" />
                  <span>Delete Post</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Caption (Only visible if unlocked) */}
      {post.caption && !isPostLocked && (
        <div className="w-full text-sm text-[var(--text-primary)] mb-3 leading-relaxed whitespace-pre-wrap break-words">
          {renderCaption(post.caption)}
        </div>
      )}

      {/* 3. Media Presentation (Image, Video, or Locked Paywall) */}
      {isPostLocked ? (
        /* Subscribers-Only Locked Card */
        <div className="w-full rounded-2xl overflow-hidden border border-[var(--border-main)] bg-gradient-to-br from-purple-950/40 via-[var(--surface-soft)] to-indigo-950/40 p-6 sm:p-8 flex flex-col items-center justify-center text-center my-3 shadow-inner relative">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.15)_0%,transparent_70%)] pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center w-full max-w-sm">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-purple-600/30 mb-3.5">
              <FiLock className="w-6 h-6" />
            </div>

            <h4 className="font-bold text-base text-[var(--text-primary)]">
              Private Content
            </h4>
            <p className="text-xs text-[var(--muted-text)] mt-1 mb-4 leading-relaxed">
              {isOwnPost
                ? "This post is available to your subscribers."
                : "This post is available to subscribers."}
            </p>

            {isOwnPost ? (
              <div className="w-full space-y-2">
                <button
                  type="button"
                  onClick={handleUnlockVIP}
                  className="w-full py-2.5 px-6 rounded-full text-xs font-bold text-purple-300 bg-purple-500/15 border border-purple-500/30 text-center tracking-wider uppercase cursor-pointer hover:bg-purple-500/20 transition"
                >
                  Author View • Your Subscribers Post
                </button>
                <p className="text-[11px] text-[var(--muted-text)]">
                  Creator accounts cannot subscribe to their own content.
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleUnlockVIP}
                disabled={checkingSub}
                className="w-full py-3 px-6 rounded-full text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/30 transition-all text-center tracking-wider uppercase cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {checkingSub ? (
                  <span>Checking Access…</span>
                ) : (
                  <span>Subscribe</span>
                )}
              </button>
            )}
          </div>
        </div>
      ) : isVideo ? (
        /* Interactive Playable Video Player */
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-[var(--border-main)] bg-black my-3 relative">
          <video
            src={videoUrl}
            poster={posterUrl || undefined}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-cover rounded-2xl bg-black"
          />
          {post.badgeTitle && (
            <div className="absolute top-3 right-3 pointer-events-none">
              <span className="inline-block text-[10px] sm:text-xs font-black tracking-widest uppercase text-white/95 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10 shadow-md">
                {post.badgeTitle}
              </span>
            </div>
          )}
        </div>
      ) : resolvedMediaUrl ? (
        /* Normal Premium Image Media */
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-[var(--border-main)] bg-[var(--surface-soft)] my-3 relative group">
          {!imageLoaded && (
            <div className="absolute inset-0 w-full h-full bg-[var(--surface-soft)] animate-pulse flex items-center justify-center text-[var(--muted-text)]">
              <FiImage className="w-8 h-8 opacity-40" />
            </div>
          )}
          <img
            src={resolvedMediaUrl}
            alt={post.caption || "Post content"}
            loading="lazy"
            onLoad={() => setImageLoaded(true)}
            onError={(e) => {
              if (!e.target.dataset.retried && resolvedMediaUrl.includes("/uploads/")) {
                e.target.dataset.retried = "true";
                e.target.src = resolvedMediaUrl.substring(resolvedMediaUrl.indexOf("/uploads/"));
              } else {
                setImageLoaded(true);
              }
            }}
            className="w-full h-full object-cover rounded-2xl transition-all duration-300 group-hover:scale-[1.01]"
          />

          {/* Central Play Button Overlay */}
          {post.hasPlayBtn && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[1px]">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/60 backdrop-blur-md border border-white/40 flex items-center justify-center text-white shadow-2xl group-hover:scale-110 transition-transform">
                <FiPlay className="w-8 h-8 sm:w-10 sm:h-10 fill-current ml-1" />
              </div>
            </div>
          )}

          {/* Badge Overlay */}
          {post.badgeTitle && (
            <div className="absolute top-4 right-4 text-right">
              <span className="inline-block text-[10px] sm:text-xs font-black tracking-widest uppercase text-white/95 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10 shadow-md">
                {post.badgeTitle}
              </span>
              {post.badgeSub && (
                <div className="text-xs sm:text-sm font-extrabold text-purple-300 drop-shadow mt-1">
                  {post.badgeSub}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Sub-cards Strip (Piper Quinn, Fappy TV, etc.) */}
      {post.subCards && post.subCards.length > 0 && (
        <div className="w-full p-3 my-3 bg-[var(--surface-soft)] border border-[var(--border-main)] rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 box-border">
          {post.subCards.map((sc, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--surface-main)] border border-[var(--border-main)] hover:border-purple-500/50 transition cursor-pointer"
            >
              {sc.isLogo ? (
                <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-black text-xs shrink-0 border border-slate-700">
                  {sc.logoText}
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-purple-400">
                  <img
                    src={sc.avatar}
                    alt={sc.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {sc.name}
                  </span>
                  <span className="w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[8px] font-bold shrink-0">
                    ✓
                  </span>
                </div>
                <span className="text-[11px] text-purple-400 font-semibold block truncate">
                  {sc.badge}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. Tags List */}
      {post.tags && post.tags.length > 0 && (
        <div className="w-full flex items-center gap-1.5 flex-wrap my-3 box-border">
          {post.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTagClick && onTagClick(tag)}
              className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--surface-soft)] border border-[var(--border-main)] text-purple-400 hover:border-purple-500/50 hover:bg-[var(--surface-input)] transition cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* 5. Interaction Action Bar (Like, Comment, Share, Bookmark, Tip) */}
      <div className="w-full flex items-center justify-between gap-3 mt-4 pt-3 border-t border-[var(--border-main)]/70 box-border">
        <div className="flex items-center gap-3 sm:gap-5">
          {/* Like Button */}
          <button
            type="button"
            onClick={handleLike}
            className={`flex items-center gap-1.5 text-xs font-bold transition cursor-pointer group ${
              liked
                ? "text-rose-500"
                : "text-[var(--muted-text)] hover:text-rose-500"
            }`}
          >
            <div className="p-1.5 rounded-full group-hover:bg-rose-500/10 transition">
              <FiHeart
                className={`w-4 h-4 transition-transform active:scale-125 ${
                  liked ? "fill-rose-500 text-rose-500 scale-110" : ""
                }`}
              />
            </div>
            <span>{likeCount}</span>
          </button>

          {/* Comment Button */}
          <button
            type="button"
            onClick={handleToggleComments}
            className="flex items-center gap-1.5 text-xs font-bold text-[var(--muted-text)] hover:text-purple-400 transition cursor-pointer group"
          >
            <div className="p-1.5 rounded-full group-hover:bg-purple-500/10 transition">
              <FiMessageCircle className="w-4 h-4" />
            </div>
            <span>{commentCount}</span>
          </button>

          {/* Share Button */}
          <button
            type="button"
            onClick={() => onShareClick && onShareClick(post)}
            className="flex items-center gap-1.5 text-xs font-bold text-[var(--muted-text)] hover:text-indigo-400 transition cursor-pointer group"
          >
            <div className="p-1.5 rounded-full group-hover:bg-indigo-500/10 transition">
              <FiShare2 className="w-4 h-4" />
            </div>
            <span>{post.shareCount || 0}</span>
          </button>

          {/* Tip / Support Button */}
          <button
            type="button"
            onClick={() => onTipClick && onTipClick(post)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-amber-400/90 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition cursor-pointer"
            title={`Send a tip to ${creatorName}`}
          >
            <IoSparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tip</span>
          </button>
        </div>

        {/* Bookmark Button */}
        <button
          type="button"
          onClick={() => onBookmarkToggle && onBookmarkToggle(post.id)}
          className={`p-2 rounded-full transition cursor-pointer ${
            isBookmarked
              ? "text-purple-400 bg-purple-500/15"
              : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
          }`}
          title={isBookmarked ? "Remove Bookmark" : "Save Bookmark"}
        >
          <FiBookmark className={`w-4 h-4 ${isBookmarked ? "fill-purple-400" : ""}`} />
        </button>
      </div>

      {/* 6. Expandable Inline Comments */}
      {showComments && (
        <div className="w-full mt-3.5 pt-3.5 border-t border-[var(--border-main)]/60 animate-fade-in flex flex-col gap-3 box-border">
          {/* Add Comment Input */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Write a comment..."
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              disabled={commentSubmitting}
              maxLength={280}
              className="flex-1 px-3.5 py-2 rounded-xl text-xs border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!commentInput.trim() || commentSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition disabled:opacity-40 cursor-pointer"
            >
              {commentSubmitting ? "Posting..." : "Reply"}
            </button>
          </form>

          {/* Comments List */}
          <div className="flex flex-col gap-2.5 max-h-56 overflow-y-auto pr-1">
            {loadingComments ? (
              <p className="text-xs text-[var(--muted-text)] py-2 text-center">Loading comments...</p>
            ) : commentsList.length === 0 ? (
              <p className="text-xs text-[var(--muted-text)] py-2 text-center">
                No comments yet. Be the first to comment!
              </p>
            ) : (
              commentsList.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]/50 text-xs flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.name}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-purple-600/20 text-purple-400 font-bold flex items-center justify-center text-[10px]">
                          {(c.name || "U")[0]?.toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-[var(--text-primary)]">{c.name}</span>
                      {c.handle && (
                        <span className="text-[10px] text-[var(--muted-text)] hidden sm:inline">
                          {c.handle}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[var(--muted-text)]">{c.time}</span>
                      {(c.userId === user?.id ||
                        user?.role === "ADMIN" ||
                        currentPost.creator?.id === user?.id) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(c.id)}
                          className="text-[var(--muted-text)] hover:text-red-400 transition cursor-pointer p-0.5"
                          title="Delete comment"
                        >
                          <FiTrash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[var(--text-primary)] leading-normal pl-7">{c.text}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Creator Subscription Checkout Modal */}
      {showSubModal && creatorId && (
        <CreatorSubscriptionModal
          isOpen={showSubModal}
          onClose={() => setShowSubModal(false)}
          creator={{
            id: creatorId,
            name: creatorName,
            avatarUrl: avatar,
          }}
          subscription={creatorSub}
          onSubscriptionUpdated={async (updated) => {
            setCreatorSub(updated);
            if (updated?.isActive) {
              dispatch(
                toastShown({
                  type: "success",
                  message: `Subscribed to ${creatorName}! VIP access unlocked.`,
                })
              );
              try {
                const res = await postsApi.get(token, currentPost.id);
                if (res.data?.data) {
                  setFreshPost(res.data.data);
                  if (onLikeChange) onLikeChange(currentPost.id, res.data.data);
                }
              } catch {}
              setIsUnlockedLocally(true);
            }
          }}
        />
      )}
      <DeletePostModal
        isOpen={confirmDeleteOpen}
        deleting={deletingPost}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeletePost}
      />
    </article>
  );
}

export default HomePostCard;
