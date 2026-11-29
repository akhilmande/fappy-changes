import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toastShown } from "../../features/ui/toastSlice";
import { FiHeart, FiMessageCircle, FiDollarSign, FiBookmark, FiLock, FiX, FiCheck, FiPlay, FiShare2 } from "react-icons/fi";

function ContentFeedPreview({ publicPosts = [], loading = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token } = useSelector((state) => state.auth);

  const [authModal, setAuthModal] = useState(null); // { open: boolean, title: string, message: string }
  const [showStickyBottom, setShowStickyBottom] = useState(false);

  // Monitor scroll for the sticky bottom prompt
  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > 420) {
        setShowStickyBottom(true);
      } else {
        setShowStickyBottom(false);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleActionClick = (actionName, creatorName = "this creator") => {
    if (!token) {
      setAuthModal({
        open: true,
        title: `Sign in to ${actionName}`,
        message: `Join Fappy to ${actionName.toLowerCase()} with ${creatorName} and unlock exclusive subscriber photos, videos, and private calls.`,
      });
    } else {
      dispatch(toastShown({ type: "info", message: `Action registered for ${creatorName}.` }));
    }
  };

  const scrollToHeroAuth = (targetMode = "login") => {
    setAuthModal(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <section className="py-6 sm:py-10 max-w-3xl mx-auto w-full">
      {/* Section Title matching Image 2 */}
      <div className="mb-6 px-2 sm:px-0">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Latest featured posts
        </h2>
      </div>

      <div className="flex flex-col gap-6">

        {/* POST 3: Real Database Posts */}
        {publicPosts.length > 0 &&
          publicPosts.map((post) => (
            <article
              key={post.id}
              className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] overflow-hidden shadow-sm hover:shadow-md transition"
            >
              <div className="p-4 flex items-center justify-between border-b border-[var(--border-main)]">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      post.creator?.avatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        post.creator?.name || "C"
                      )}&background=8d5bff&color=fff`
                    }
                    alt={post.creator?.name || "Creator"}
                    className="w-11 h-11 rounded-full object-cover shrink-0 ring-2 ring-purple-500/30"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-[var(--text-primary)] hover:underline cursor-pointer">
                        {post.creator?.name || "Creator"}
                      </span>
                      <span className="w-4 h-4 rounded-full bg-[#00aff0] text-white flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[var(--muted-text)]">
                      <span>@{post.creator?.name?.toLowerCase().replace(/\s+/g, "") || "creator"}</span>
                      <span>•</span>
                      <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-1.5"
                  onClick={() => handleActionClick("more options", post.creator?.name)}
                >
                  •••
                </button>
              </div>

              <div className="p-4 pt-3 text-sm text-[var(--text-primary)] leading-relaxed">
                <p>{post.caption}</p>
              </div>

              {post.mediaUrl && (
                <div className="relative w-full aspect-[16/10] bg-neutral-900 overflow-hidden">
                  <img
                    src={post.mediaUrl}
                    alt="Post media"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    className="flex items-center gap-1.5 text-[var(--muted-text)] hover:text-red-500 transition cursor-pointer"
                    onClick={() => handleActionClick("like this post", post.creator?.name)}
                  >
                    <FiHeart className="w-5 h-5" />
                    <span className="text-xs font-bold">{post.likeCount || 0} likes</span>
                  </button>

                  <button
                    type="button"
                    className="flex items-center gap-1.5 text-[var(--muted-text)] hover:text-[#00aff0] transition cursor-pointer"
                    onClick={() => handleActionClick("comment on this post", post.creator?.name)}
                  >
                    <FiMessageCircle className="w-5 h-5" />
                    <span className="text-xs font-bold">Comment</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-1 cursor-pointer"
                  onClick={() => handleActionClick("bookmark this post", post.creator?.name)}
                >
                  <FiBookmark className="w-5 h-5" />
                </button>
              </div>
            </article>
          ))}
      </div>

      {/* Auth Prompt Modal ("lakin usme login register karne ko bolega") */}
      {authModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setAuthModal(null)}
        >
          <div
            className="w-full max-w-md bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-6 sm:p-8 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAuthModal(null)}
              className="absolute top-4 right-4 text-[var(--muted-text)] hover:text-[var(--text-primary)] p-2 rounded-full hover:bg-[var(--surface-soft)] transition"
            >
              <FiX className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center text-white mb-4 shadow-lg"
                style={{
                  background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                  boxShadow: "0 6px 20px rgba(0, 175, 240, 0.4)",
                }}
              >
                <FiLock className="w-8 h-8" />
              </div>

              <h3 className="text-xl sm:text-2xl font-black text-[var(--text-primary)] mb-2">
                {authModal.title}
              </h3>

              <p className="text-sm text-[var(--muted-text)] leading-relaxed mb-6">
                {authModal.message}
              </p>

              <div className="flex flex-col gap-3 w-full">
                <button
                  type="button"
                  onClick={() => scrollToHeroAuth("login")}
                  className="w-full py-3.5 rounded-full text-white font-bold text-sm tracking-wider uppercase transition-all shadow-md cursor-pointer"
                  style={{
                    background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                    boxShadow: "0 4px 14px rgba(0, 175, 240, 0.35)",
                  }}
                >
                  Log In to Continue
                </button>

                <button
                  type="button"
                  onClick={() => scrollToHeroAuth("signup")}
                  className="w-full py-3 rounded-full font-bold text-sm text-[var(--text-primary)] border border-[var(--border-main)] hover:bg-[var(--surface-soft)] transition"
                >
                  Create Free Account
                </button>
              </div>

              <span className="text-[11px] text-[var(--muted-text)] mt-4">
                Takes less than 30 seconds • Instant access
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Sticky Bottom Bar when Scrolling */}
      {showStickyBottom && !token && (
        <aside
          aria-label="Join Fappy banner"
          className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--surface-main)]/95 backdrop-blur-md border-t border-[var(--border-main)] py-3 px-4 shadow-2xl transition-transform animate-slide-up"
        >
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
            <div className="hidden sm:flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0"
                style={{ background: "#00aff0" }}
              >
                OF
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)] leading-tight">
                  Don&apos;t miss the latest posts from creators you love
                </p>
                <p className="text-xs text-[var(--muted-text)]">
                  Log in or sign up to like, comment, and unlock exclusive content.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => scrollToHeroAuth("login")}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-full text-xs font-bold border border-[var(--border-main)] hover:bg-[var(--surface-soft)] text-[var(--text-primary)] transition"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => scrollToHeroAuth("signup")}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-full text-xs font-bold text-white transition-all shadow-md"
                style={{
                  background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                }}
              >
                Sign Up
              </button>
            </div>
          </div>
        </aside>
      )}
    </section>
  );
}

export default ContentFeedPreview;
