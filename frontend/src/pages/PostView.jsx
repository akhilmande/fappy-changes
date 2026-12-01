import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { postsApi } from "../api/client";
import PostCard from "../components/posts/PostCard";

// /posts/:id — where a shared link lands. Same locking rules as the feed, so a
// non-subscriber following a link to a premium post sees the paywall, not the
// media. Signed-out visitors are bounced to login by ProtectedRoute first.
function PostView() {
  const { postId } = useParams();
  const navigate = useNavigate();
  const token = useSelector((state) => state.auth.token);
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!token) return;
      setLoading(true);
      try {
        const { data } = await postsApi.get(token, postId);
        if (!cancelled) setPost(data.data);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || "This post isn't available.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, postId]);

  return (
    <section className="max-w-2xl mx-auto my-6">
      {loading ? (
        <p className="muted">Loading post…</p>
      ) : error ? (
        <div className="card" style={{ padding: "1.5rem", textAlign: "center" }}>
          <p className="error-text">{error}</p>
          <Link to="/fan/feed" className="btn primary" style={{ marginTop: 12 }}>
            Go to the feed
          </Link>
        </div>
      ) : (
        post && (
          <>
            <PostCard
              post={post}
              onChange={(patch) => setPost((p) => ({ ...p, ...patch }))}
              onDelete={() => navigate("/")}
            />
            {post.creator?.id && (
              <p style={{ marginTop: 14, textAlign: "center" }}>
                <Link to={`/creators/${post.creator.id}`} className="btn ghost-btn">
                  View {post.creator.name}'s profile
                </Link>
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}

export default PostView;
