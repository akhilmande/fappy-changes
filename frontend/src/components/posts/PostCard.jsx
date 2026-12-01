import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FiHeart,
  FiMessageCircle,
  FiShare2,
  FiBookmark,
  FiMoreHorizontal,
  FiCheck,
  FiCopy,
  FiUser,
  FiLock,
  FiSend,
  FiTrash2,
} from "react-icons/fi";
import { postsApi, subscriptionApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";
import FollowButton from "../FollowButton";
import CreatorSubscriptionModal from "../subscription/CreatorSubscriptionModal";
import DeletePostModal from "./DeletePostModal";

const timeAgo = (iso) => {
  if (!iso) return "recently";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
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

function PostCard({ post, onChange, onDelete, onTagClick, isBookmarked: initialBookmarked, onBookmarkToggle }) {
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);

  const navigate = useNavigate();
  const [liked, setLiked] = useState(post.likedByMe ?? false);
  const [likeCount, setLikeCount] = useState(post.likeCount ?? 0);
  const [shareCount, setShareCount] = useState(post.shareCount ?? 0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentInput, setCommentInput] = useState("");
  const [commentsList, setCommentsList] = useState([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentCount, setCommentCount] = useState(
    post.commentCount ?? post.commentsCount ?? post.comments ?? 0
  );

  // VIP Subscription state
  const [showSubModal, setShowSubModal] = useState(false);
  const [checkingSub, setCheckingSub] = useState(false);
  const [creatorSub, setCreatorSub] = useState(null);
  const [isUnlockedLocally, setIsUnlockedLocally] = useState(false);
  const [freshPost, setFreshPost] = useState(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);

  const [bookmarked, setBookmarked] = useState(() => {
    if (initialBookmarked !== undefined) return initialBookmarked;
    try {
      const saved = JSON.parse(
        localStorage.getItem("fappy_saved_posts") ||
        localStorage.getItem("zenvio_saved_posts") ||
        "[]"
      );
      return saved.includes(post.id);
    } catch {
      return false;
    }
  });

  const moreMenuRef = useRef(null);

  const currentPost = freshPost || post;

  useEffect(() => {
    setLiked(currentPost.likedByMe ?? false);
    setLikeCount(currentPost.likeCount ?? 0);
    setShareCount(currentPost.shareCount ?? 0);
    if (!commentsLoaded) {
      setCommentCount(
        currentPost.commentCount ?? currentPost.commentsCount ?? currentPost.comments ?? 0
      );
    }
  }, [
    currentPost.likedByMe,
    currentPost.likeCount,
    currentPost.shareCount,
    currentPost.commentCount,
    currentPost.commentsCount,
    currentPost.comments,
    commentsLoaded,
  ]);

  useEffect(() => {
    if (initialBookmarked !== undefined) {
      setBookmarked(initialBookmarked);
    }
  }, [initialBookmarked]);

  // Click outside listener for more menu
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

  const creatorId = currentPost.creator?.id || currentPost.creatorId;
  const creatorName = currentPost.creator?.name || "Creator";
  const creatorHandle = `@${creatorName.toLowerCase().replace(/\s+/g, "")}`;
  const isOwnPost = Boolean(user?.id && creatorId && user.id === creatorId);
  const isPostLocked = !isUnlockedLocally && Boolean(currentPost.locked);

  const handleUnlockVIP = async () => {
    if (!token || !user) {
      dispatch(toastShown({ type: "info", message: "Please log in to unlock VIP content." }));
      navigate("/login");
      return;
    }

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
          if (onChange) onChange(res.data.data);
          setIsUnlockedLocally(true);
        }
      } catch {}
      return;
    }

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
          if (onChange) onChange(res.data.data);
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

  // Robust avatar resolution
  let avatar =
    post.creator?.avatarUrl ||
    post.creator?.profilePicture ||
    post.creator?.avatar;

  if (avatar && avatar.includes("name=Creator") && creatorName) {
    avatar = avatar.replace("name=Creator", `name=${encodeURIComponent(creatorName)}`);
  }

  if (!avatar) {
    avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      creatorName
    )}&background=7c3aed&color=fff&size=96`;
  }

  // Like / Unlike handling (Optimistic UI)
  const handleLike = async () => {
    if (likeBusy || post.locked) return;
    if (!token) {
      dispatch(toastShown({ type: "info", message: "Please log in to like posts." }));
      return;
    }

    const wasLiked = liked;
    const nextCount = Math.max(0, likeCount + (wasLiked ? -1 : 1));

    setLiked(!wasLiked);
    setLikeCount(nextCount);
    if (onChange) {
      onChange({ likedByMe: !wasLiked, likeCount: nextCount });
    }

    setLikeBusy(true);
    try {
      const { data } = wasLiked
        ? await postsApi.unlike(token, post.id)
        : await postsApi.like(token, post.id);

      if (data?.data) {
        setLiked(data.data.likedByMe ?? !wasLiked);
        setLikeCount(data.data.likeCount ?? nextCount);
        if (onChange) onChange(data.data);
      }
    } catch (err) {
      // Rollback
      setLiked(wasLiked);
      setLikeCount(post.likeCount || 0);
      if (onChange) {
        onChange({ likedByMe: wasLiked, likeCount: post.likeCount || 0 });
      }
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Couldn't update like status.",
        })
      );
    } finally {
      setLikeBusy(false);
    }
  };

  // Share handling
  const handleShare = async () => {
    if (shareBusy) return;
    const url = `${window.location.origin}/posts/${post.id}`;
    const title = `${creatorName} on Fappy`;

    setShareBusy(true);
    try {
      let channel = "LINK";
      if (navigator.share) {
        await navigator.share({ title, text: post.caption || title, url });
        channel = "NATIVE";
      } else {
        const copied = await copyToClipboard(url);
        if (!copied) throw new Error("copy-failed");
        dispatch(toastShown({ type: "success", message: "Post link copied to clipboard!" }));
      }

      const { data } = await postsApi.share(token, post.id, channel);
      if (data?.data) {
        setShareCount(data.data.shareCount ?? shareCount + 1);
        if (onChange) onChange(data.data);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        const copied = await copyToClipboard(url);
        if (copied) {
          dispatch(toastShown({ type: "success", message: "Post link copied to clipboard!" }));
        }
      }
    } finally {
      setShareBusy(false);
    }
  };

  // Bookmark toggle
  const toggleBookmark = () => {
    const nextState = !bookmarked;
    setBookmarked(nextState);

    try {
      const saved = JSON.parse(
        localStorage.getItem("fappy_saved_posts") ||
        localStorage.getItem("zenvio_saved_posts") ||
        "[]"
      );
      const nextSaved = nextState
        ? [...new Set([...saved, post.id])]
        : saved.filter((id) => id !== post.id);
      localStorage.setItem("fappy_saved_posts", JSON.stringify(nextSaved));
    } catch {}

    if (onBookmarkToggle) {
      onBookmarkToggle(post.id);
    }

    dispatch(
      toastShown({
        type: nextState ? "success" : "info",
        message: nextState ? "Post saved to bookmarks!" : "Post removed from bookmarks.",
      })
    );
  };

  const handleCopyLink = async () => {
    setShowMoreMenu(false);
    const url = `${window.location.origin}/posts/${post.id}`;
    const ok = await copyToClipboard(url);
    if (ok) {
      dispatch(toastShown({ type: "success", message: "Post link copied to clipboard!" }));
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
        avatarUrl: c.user?.avatarUrl,
        text: c.text || c.content || "",
        time: timeAgo(c.createdAt),
        createdAt: c.createdAt,
        userId: c.userId,
      }));
      setCommentsList(formatted);
      const newTotal = data?.total ?? formatted.length;
      setCommentCount(newTotal);
      setCommentsLoaded(true);
      onChange?.({ commentCount: newTotal });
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
      const nextCount = saved.commentCount ?? commentCount + 1;
      setCommentCount(nextCount);
      setCommentsLoaded(true);
      onChange?.({ commentCount: nextCount });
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
      const nextCount = Math.max(0, commentCount - 1);
      setCommentCount(nextCount);
      onChange?.({ commentCount: nextCount });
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

  // Video or Image detection with localStorage vault video fallback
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
    (isPostVideo ? resolvedMediaUrl : null);

  const posterUrl =
    post.thumbnailUrl ||
    vaultVideo?.thumbnail ||
    (!isPostVideo ? resolvedMediaUrl : undefined);

  const isVideo = Boolean(videoUrl);

  return (
    <article className="w-full max-w-full overflow-hidden box-border rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 mb-5 shadow-xs transition duration-200 hover:border-gray-200 dark:hover:border-zinc-700">
      {/* 1. Post Header */}
      <div className="w-full flex items-start justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          {/* Creator Profile Image */}
          <Link
            to={creatorId ? `/creators/${creatorId}` : "#"}
            className="shrink-0 relative block"
          >
            <img
              src={avatar}
              alt={creatorName}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover ring-1 ring-[var(--border-main)] shadow-xs bg-[var(--surface-soft)]"
              onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  creatorName
                )}&background=7c3aed&color=fff&size=96`;
              }}
            />
          </Link>

          {/* Creator Name, Verification, Handle & Post Time */}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                to={creatorId ? `/creators/${creatorId}` : "#"}
                className="font-bold text-sm sm:text-base text-[var(--text-primary)] hover:text-purple-600 transition truncate no-underline"
              >
                {creatorName}
              </Link>
              <span
                className="inline-flex items-center justify-center w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-purple-600 text-white text-[9px] shadow-xs shrink-0"
                title="Verified Creator"
              >
                <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              {post.visibility === "SUBSCRIBERS" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  EXCLUSIVE
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] mt-0.5">
              <span className="truncate">{creatorHandle}</span>
              <span>·</span>
              <span className="shrink-0">{timeAgo(post.createdAt)}</span>
            </div>
          </div>
        </div>

        {/* Right side: Follow Button & Three-dot menu */}
        <div className="flex items-center gap-2 shrink-0">
          <FollowButton
            creatorUserId={creatorId}
            initialFollowing={post.followingCreator}
            size="sm"
            className="text-xs"
          />

          {/* Three-dot options menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
              aria-label="More options"
            >
              <FiMoreHorizontal className="w-5 h-5" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-48 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xl p-1.5 z-30 animate-fade-in flex flex-col gap-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition cursor-pointer"
                >
                  <FiCopy className="w-3.5 h-3.5 text-purple-400" />
                  <span>Copy Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    handleShare();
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
                    toggleBookmark();
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-soft)] flex items-center gap-2 transition cursor-pointer"
                >
                  <FiBookmark className="w-3.5 h-3.5 text-purple-400" />
                  <span>{bookmarked ? "Remove Bookmark" : "Save Bookmark"}</span>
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
      </div>

      {/* 2. Post Caption (Only visible if unlocked) */}
      {post.caption && !isPostLocked && (
        <p className="w-full text-sm sm:text-[15px] text-gray-800 dark:text-gray-100 mb-3 leading-relaxed whitespace-pre-wrap break-words">
          {post.caption}
        </p>
      )}

      {/* 3. Media Presentation (Image, Video, or Locked Card) */}
      {isPostLocked ? (
        /* Subscribers-only locked card with Fappy purple styling */
        <div className="w-full rounded-2xl overflow-hidden border border-purple-500/20 bg-gradient-to-br from-purple-950/20 via-[var(--surface-soft)] to-indigo-950/20 p-6 sm:p-8 flex flex-col items-center justify-center text-center my-3 shadow-inner relative">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-purple-600/25 mb-3">
            <FiLock className="w-6 h-6" />
          </div>

          <h4 className="font-bold text-base text-[var(--text-primary)] mb-1">
            Private Content
          </h4>
          <p className="text-xs text-[var(--muted-text)] max-w-sm mb-4 leading-relaxed">
            {isOwnPost
              ? "This post is available to your subscribers."
              : "This post is available to subscribers."}
          </p>

          {isOwnPost ? (
            <div className="w-full max-w-xs space-y-1.5">
              <button
                type="button"
                onClick={handleUnlockVIP}
                className="w-full py-2.5 px-6 rounded-full font-bold text-xs sm:text-sm text-purple-300 bg-purple-500/15 border border-purple-500/30 transition tracking-wider uppercase text-center cursor-pointer hover:bg-purple-500/20"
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
              className="w-full max-w-xs py-3 px-6 rounded-full font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/30 transition-all tracking-wider uppercase text-center cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {checkingSub ? (
                <span>Checking Access…</span>
              ) : (
                <span>Subscribe</span>
              )}
            </button>
          )}
        </div>
      ) : isVideo ? (
        /* Video Player */
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-gray-100 dark:border-zinc-800 bg-black my-3 relative">
          <video
            src={videoUrl}
            poster={posterUrl}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-cover rounded-2xl bg-black"
          />
        </div>
      ) : resolvedMediaUrl ? (
        /* Image */
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950 my-3 relative">
          <img
            src={resolvedMediaUrl}
            alt={post.caption || "Post content"}
            className="w-full h-full object-cover rounded-2xl"
            loading="lazy"
            onError={(e) => {
              if (!e.target.dataset.retried && resolvedMediaUrl.includes("/uploads/")) {
                e.target.dataset.retried = "true";
                e.target.src = resolvedMediaUrl.substring(resolvedMediaUrl.indexOf("/uploads/"));
              }
            }}
          />
        </div>
      ) : null}

      {/* 4. Hashtags / Tags */}
      {post.tags?.length > 0 && (
        <div className="w-full flex items-center gap-1.5 flex-wrap my-3 box-border">
          {post.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTagClick?.(tag)}
              className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--surface-soft)] border border-[var(--border-main)] text-purple-500 hover:text-purple-400 hover:border-purple-500/50 transition cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* 5. Engagement Action Bar (Like, Comment, Share, Bookmark) */}
      <div className="w-full flex items-center justify-between gap-3 mt-3 pt-3 border-t border-gray-100 dark:border-zinc-800 box-border">
        <div className="flex items-center gap-4 sm:gap-6">
          {/* Like Button */}
          <button
            type="button"
            onClick={handleLike}
            disabled={post.locked}
            className={`flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer group ${
              liked
                ? "text-rose-500"
                : "text-[var(--muted-text)] hover:text-rose-500"
            }`}
            title={post.locked ? "Subscribe to like" : liked ? "Unlike" : "Like"}
          >
            <div className="p-1 rounded-full group-hover:bg-rose-500/10 transition">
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
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-purple-500 transition cursor-pointer group"
            title="Comments"
          >
            <div className="p-1 rounded-full group-hover:bg-purple-500/10 transition">
              <FiMessageCircle className="w-4 h-4" />
            </div>
            <span>{commentCount}</span>
          </button>

          {/* Share Button */}
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-indigo-500 transition cursor-pointer group"
            title="Share post"
          >
            <div className="p-1 rounded-full group-hover:bg-indigo-500/10 transition">
              <FiShare2 className="w-4 h-4" />
            </div>
            <span>{shareCount}</span>
          </button>
        </div>

        {/* Bookmark Button */}
        <button
          type="button"
          onClick={toggleBookmark}
          className={`p-1.5 rounded-full transition cursor-pointer ${
            bookmarked
              ? "text-purple-600 bg-purple-500/15"
              : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
          }`}
          title={bookmarked ? "Remove Bookmark" : "Save Bookmark"}
        >
          <FiBookmark
            className={`w-4 h-4 ${bookmarked ? "fill-purple-600" : ""}`}
          />
        </button>
      </div>

      {/* 6. Expandable Inline Comments */}
      {showComments && (
        <div className="w-full mt-3 pt-3 border-t border-gray-100 dark:border-zinc-800 animate-fade-in flex flex-col gap-2.5 box-border">
          {/* Add comment form */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Write a comment..."
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              disabled={commentSubmitting}
              className="flex-1 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm border border-[var(--border-main)] bg-[var(--surface-soft)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 transition disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!commentInput.trim() || commentSubmitting}
              className="p-2 rounded-xl bg-purple-600 text-white disabled:opacity-40 hover:bg-purple-500 transition cursor-pointer"
              title="Post comment"
            >
              <FiSend className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Comments list */}
          <div className="flex flex-col gap-2 max-h-52 overflow-y-auto pr-1">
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
                  className="text-xs p-2.5 rounded-xl bg-[var(--surface-soft)] flex flex-col gap-1 border border-[var(--border-main)]/30"
                >
                  <div className="flex items-center justify-between font-bold text-[var(--text-primary)]">
                    <div className="flex items-center gap-1.5">
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.name}
                          className="w-4 h-4 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-4 h-4 rounded-full bg-purple-600/20 text-purple-400 font-bold flex items-center justify-center text-[9px]">
                          {(c.name || "U")[0]?.toUpperCase()}
                        </div>
                      )}
                      <span>{c.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[var(--muted-text)] font-normal">
                        {c.time}
                      </span>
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
                  <p className="text-[var(--text-primary)] text-xs pl-5.5">{c.text}</p>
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
                  if (onChange) onChange(res.data.data);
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

export default PostCard;
