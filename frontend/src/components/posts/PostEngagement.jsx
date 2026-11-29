import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FiHeart, FiShare2 } from "react-icons/fi";
import { postsApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";

// Like + share bar for a post. Both counters live in the parent's post object;
// this component reports every change up through `onChange(engagement)` so the
// feed/list keeps a single source of truth for the card it already rendered.
//
// Liking is optimistic (the heart flips instantly, then the server's authoritative
// counts overwrite it). Locked premium posts can't be liked — the server refuses
// too — but they CAN be shared: the recipient simply lands on the paywall.
const shareLinkFor = (postId) => `${window.location.origin}/posts/${postId}`;

// Copy to clipboard, falling back to a legacy textarea for insecure origins
// (plain-http LAN IPs, where navigator.clipboard is undefined).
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

function PostEngagement({ post, onChange }) {
  const dispatch = useDispatch();
  const token = useSelector((state) => state.auth.token);
  const [busy, setBusy] = useState(false);

  const toggleLike = async () => {
    if (busy || post.locked) return;
    const wasLiked = post.likedByMe;

    // Optimistic flip so the tap feels instant.
    onChange({
      likedByMe: !wasLiked,
      likeCount: Math.max(0, (post.likeCount || 0) + (wasLiked ? -1 : 1)),
    });

    setBusy(true);
    try {
      const { data } = wasLiked
        ? await postsApi.unlike(token, post.id)
        : await postsApi.like(token, post.id);
      onChange(data.data); // authoritative counts
    } catch (err) {
      onChange({ likedByMe: wasLiked, likeCount: post.likeCount || 0 }); // roll back
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || "Couldn't update your like.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Share first, count after: we only record a share once the OS sheet or the
  // clipboard actually accepted it, so a cancelled share doesn't inflate stats.
  const share = async () => {
    if (busy) return;
    const url = shareLinkFor(post.id);
    const title = post.creator?.name ? `${post.creator.name} on Creator Platform` : "Creator Platform";

    setBusy(true);
    try {
      let channel = "LINK";
      if (navigator.share) {
        await navigator.share({ title, text: post.caption || title, url });
        channel = "NATIVE";
      } else {
        const copied = await copyToClipboard(url);
        if (!copied) throw new Error("copy-failed");
        dispatch(toastShown({ type: "success", message: "Link copied to clipboard." }));
      }

      const { data } = await postsApi.share(token, post.id, channel);
      onChange(data.data);
    } catch (err) {
      // The user dismissing the native share sheet is not an error.
      if (err?.name !== "AbortError") {
        dispatch(toastShown({ type: "error", message: `Couldn't share this post. Link: ${url}` }));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2" style={{ marginTop: 10 }}>
      <button
        type="button"
        className="btn ghost-btn"
        onClick={toggleLike}
        disabled={post.locked}
        title={post.locked ? "Subscribe to like this post" : post.likedByMe ? "Unlike" : "Like"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          color: post.likedByMe ? "#ef4444" : undefined,
          opacity: post.locked ? 0.5 : 1,
        }}
      >
        <FiHeart style={{ fill: post.likedByMe ? "#ef4444" : "none" }} />
        {post.likeCount || 0}
      </button>

      <button
        type="button"
        className="btn ghost-btn"
        onClick={share}
        title="Share this post"
        style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
      >
        <FiShare2 />
        {post.shareCount || 0}
      </button>
    </div>
  );
}

export default PostEngagement;
