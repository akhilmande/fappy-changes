import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { postsApi } from "../api/client";
import { loginUser, signupUser } from "../features/auth/authSlice";
import { toastShown } from "../features/ui/toastSlice";
import logo from "../assets/videoLogo.png";

// Icons
import {
  FiHeart,
  FiMessageCircle,
  FiDollarSign,
  FiBookmark,
  FiLock,
  FiX,
  FiPlay,
} from "react-icons/fi";



function LandingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user, loading: authLoading, error: authError } = useSelector((state) => state.auth);

  // Top Auth Hero Form State
  const [heroMode, setHeroMode] = useState("login"); // 'login' | 'signup'
  const [heroEmail, setHeroEmail] = useState("");
  const [heroPassword, setHeroPassword] = useState("");
  const [heroName, setHeroName] = useState("");
  const [heroRole, setHeroRole] = useState("fan"); // 'fan' | 'creator'
  const [heroLocalError, setHeroLocalError] = useState("");

  // Real Database Posts
  const [dbPosts, setDbPosts] = useState([]);
  const [likesState, setLikesState] = useState({});

  // Auth Prompt Modal State ("lakin usme login register karne ko bolega")
  const [authModal, setAuthModal] = useState({
    open: false,
    action: "",
    targetName: "",
  });
  const [modalMode, setModalMode] = useState("login");
  const [modalEmail, setModalEmail] = useState("");
  const [modalPassword, setModalPassword] = useState("");
  const [modalName, setModalName] = useState("");
  const [modalRole, setModalRole] = useState("fan");
  const [modalError, setModalError] = useState("");

  // Sticky bottom banner
  const [showStickyBottom, setShowStickyBottom] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > 480) {
        setShowStickyBottom(true);
      } else {
        setShowStickyBottom(false);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Fetch real posts from DB
  useEffect(() => {
    let cancelled = false;
    postsApi
      .top({ limit: 10 })
      .then((res) => {
        if (!cancelled) setDbPosts(res.data?.data?.posts || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle Hero Form Submission (Log in / Sign up)
  const handleHeroSubmit = async (e) => {
    e.preventDefault();
    setHeroLocalError("");

    if (!heroEmail.trim() || !heroPassword) {
      setHeroLocalError("Please enter both email and password.");
      return;
    }

    if (heroMode === "signup" && !heroName.trim()) {
      setHeroLocalError("Please enter your full name.");
      return;
    }

    try {
      if (heroMode === "login") {
        const result = await dispatch(
          loginUser({ email: heroEmail.trim(), password: heroPassword })
        ).unwrap();
        dispatch(
          toastShown({
            type: "success",
            message: `Welcome back, ${result.user?.name || "User"}!`,
          })
        );
        if (result.user?.role?.toLowerCase() === "admin") {
          navigate("/admin/dashboard");
        } else {
          navigate("/");
        }
      } else {
        const result = await dispatch(
          signupUser({
            name: heroName.trim(),
            email: heroEmail.trim(),
            password: heroPassword,
            role: heroRole,
          })
        ).unwrap();
        dispatch(
          toastShown({
            type: "success",
            message: "Account created successfully!",
          })
        );
        navigate("/");
      }
    } catch (err) {
      setHeroLocalError(
        typeof err === "string" ? err : "Authentication failed. Please verify credentials."
      );
    }
  };

  // Handle Modal Form Submission
  const handleModalSubmit = async (e) => {
    e.preventDefault();
    setModalError("");

    if (!modalEmail.trim() || !modalPassword) {
      setModalError("Please enter both email and password.");
      return;
    }

    if (modalMode === "signup" && !modalName.trim()) {
      setModalError("Please enter your name.");
      return;
    }

    try {
      if (modalMode === "login") {
        const result = await dispatch(
          loginUser({ email: modalEmail.trim(), password: modalPassword })
        ).unwrap();
        dispatch(
          toastShown({
            type: "success",
            message: `Welcome back, ${result.user?.name || "User"}!`,
          })
        );
        setAuthModal({ open: false, action: "", targetName: "" });
        if (result.user?.role?.toLowerCase() === "admin") {
          navigate("/admin/dashboard");
        } else {
          navigate("/");
        }
      } else {
        const result = await dispatch(
          signupUser({
            name: modalName.trim(),
            email: modalEmail.trim(),
            password: modalPassword,
            role: modalRole,
          })
        ).unwrap();
        dispatch(
          toastShown({
            type: "success",
            message: "Account created successfully!",
          })
        );
        setAuthModal({ open: false, action: "", targetName: "" });
        navigate("/");
      }
    } catch (err) {
      setModalError(typeof err === "string" ? err : "Authentication failed.");
    }
  };

  // Require Auth Trigger on Any Post Interaction
  const promptAuth = (actionName, targetName = "this creator") => {
    if (!token) {
      setAuthModal({
        open: true,
        action: actionName,
        targetName,
      });
      setModalError("");
      return false;
    }
    return true;
  };

  const handleLike = (postId, initialCount, authorName) => {
    if (!promptAuth("like this post", authorName)) return;

    setLikesState((prev) => {
      const current = prev[postId] || { liked: false, count: initialCount };
      const newLiked = !current.liked;
      const newCount = newLiked ? current.count + 1 : Math.max(0, current.count - 1);
      return {
        ...prev,
        [postId]: { liked: newLiked, count: newCount },
      };
    });
  };

  const handleSocialClick = (provider) => {
    dispatch(
      toastShown({
        type: "info",
        message: `${provider} authentication is coming soon. Please log in with email.`,
      })
    );
  };

  const scrollToHeroAuth = () => {
    setAuthModal({ open: false, action: "", targetName: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const combinedPosts = dbPosts;

  return (
    <div className="w-full min-h-screen bg-[var(--surface-main)] text-[var(--text-primary)]">
      
      {/* ========================================================
          1. TOP HERO BANNER: LEFT CYAN BANNER + RIGHT AUTH CARD
             (EXACT MATCH TO PLATFORM PREVIEW)
         ======================================================== */}
      <section className="w-full bg-[var(--surface-main)] border-b border-[var(--border-main)]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 min-h-[460px] lg:min-h-[500px]">
          
          {/* Left Panel: Vibrant Cyan Banner (#00aff0) */}
          <div
            className="lg:col-span-7 relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-white overflow-hidden"
            style={{
              background: "linear-gradient(135deg, #009de0 0%, #00aff0 50%, #00c0ff 100%)",
            }}
          >
            {/* Watermark circle glow */}
            <div className="absolute -right-20 -bottom-20 w-96 h-96 rounded-full bg-white/10 blur-3xl pointer-events-none" />
            <div className="absolute top-1/4 left-1/4 w-80 h-80 rounded-full bg-white/5 blur-2xl pointer-events-none" />

            {/* Fappy Brand Logo */}
            <div className="relative z-10 flex items-center">
              <img
                src={logo}
                alt="Fappy"
                className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_4px_16px_rgba(0,0,0,0.35)]"
              />
            </div>

            {/* Center Big Bold Headline matching Image 2 */}
            <div className="relative z-10 my-auto py-10">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-[1.18] tracking-tight max-w-lg drop-shadow-sm">
                Sign up to support your favorite creators
              </h1>
            </div>

            {/* Bottom info */}
            <div className="relative z-10 flex items-center gap-3 text-xs text-white/80 font-medium">
              <span>Verified Creator Community</span>
              <span>•</span>
              <span>Exclusive Media Drops</span>
            </div>
          </div>

          {/* Right Panel: Interactive Log in / Sign up Form OR Logged-In Card */}
          <div className="lg:col-span-5 bg-[var(--surface-main)] p-6 sm:p-10 flex flex-col justify-center">
            {token ? (
              <div className="flex flex-col items-center text-center py-4">
                <div className="relative mb-3">
                  <div className="w-20 h-20 rounded-full border-4 border-[#00aff0] overflow-hidden shadow-lg bg-[#00aff0]/10 flex items-center justify-center">
                    <img
                      src={
                        user?.avatarUrl ||
                        user?.profilePicture ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || "U")}&background=00aff0&color=fff&size=160`
                      }
                      alt={user?.name || "User"}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)]"></span>
                </div>

                <h2 className="text-2xl font-black text-[var(--text-primary)]">
                  Welcome back, {user?.name || "Member"}!
                </h2>
                <p className="text-xs text-[var(--muted-text)] mt-1 font-medium">
                  {user?.role?.toLowerCase() === "creator"
                    ? "Creator Account Active"
                    : user?.role?.toLowerCase() === "admin"
                    ? "Administrator Account Active"
                    : "Supporter Account Active"}
                </p>

                <div className="w-full flex flex-col gap-2.5 mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      const role = user?.role?.toLowerCase();
                      if (role === "admin") navigate("/admin");
                      else if (role === "creator") navigate("/creator");
                      else navigate("/fan");
                    }}
                    className="w-full py-3 px-4 rounded-full text-white font-extrabold text-xs tracking-wider transition-all shadow-md cursor-pointer hover:brightness-110"
                    style={{
                      background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                      boxShadow: "0 4px 14px rgba(0, 175, 240, 0.35)",
                    }}
                  >
                    GO TO MY DASHBOARD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const role = user?.role?.toLowerCase();
                      if (role === "creator") navigate("/creator/posts");
                      else navigate("/fan/feed");
                    }}
                    className="w-full py-2.5 px-4 rounded-full font-bold text-xs border border-[var(--border-main)] hover:bg-[var(--surface-soft)] text-[var(--text-primary)] transition cursor-pointer"
                  >
                    Browse Feed & Creators
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Header Title with mode toggle */}
            <div className="flex items-center justify-between border-b border-[var(--border-main)] pb-3 mb-5">
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                {heroMode === "login" ? "Log in" : "Sign up"}
              </h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setHeroMode("login");
                    setHeroLocalError("");
                  }}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                    heroMode === "login"
                      ? "bg-[#00aff0] text-white shadow-sm"
                      : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeroMode("signup");
                    setHeroLocalError("");
                  }}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                    heroMode === "signup"
                      ? "bg-[#00aff0] text-white shadow-sm"
                      : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>

            {/* Live Auth Form */}
            <form onSubmit={handleHeroSubmit} className="flex flex-col gap-3.5">
              {heroLocalError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
                  {heroLocalError}
                </div>
              )}
              {authError && !heroLocalError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
                  {authError}
                </div>
              )}

              {heroMode === "signup" && (
                <div>
                  <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    placeholder="Full name"
                    value={heroName}
                    onChange={(e) => setHeroName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1">
                  Email
                </label>
                <input
                  type="email"
                  placeholder="Email"
                  value={heroEmail}
                  onChange={(e) => setHeroEmail(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider">
                    Password
                  </label>
                  {heroMode === "login" && (
                    <Link to="/login" className="text-xs text-[#00aff0] hover:underline font-semibold">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  type="password"
                  placeholder="Password"
                  value={heroPassword}
                  onChange={(e) => setHeroPassword(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm"
                  required
                />
              </div>

              {heroMode === "signup" && (
                <div className="pt-1">
                  <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
                    Account Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHeroRole("fan")}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        heroRole === "fan"
                          ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                          : "border-[var(--border-main)] text-[var(--muted-text)]"
                      }`}
                    >
                      Fan (Viewer)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroRole("creator")}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        heroRole === "creator"
                          ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                          : "border-[var(--border-main)] text-[var(--muted-text)]"
                      }`}
                    >
                      Creator
                    </button>
                  </div>
                </div>
              )}

              {/* Cyan Submit Button matching Image 2 */}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full mt-2 py-3 rounded-full text-white font-extrabold text-sm tracking-wider uppercase transition-all shadow-md cursor-pointer disabled:opacity-50"
                style={{
                  background: "#00aff0",
                  boxShadow: "0 4px 14px rgba(0, 175, 240, 0.35)",
                }}
              >
                {authLoading
                  ? "Processing..."
                  : heroMode === "login"
                  ? "LOG IN"
                  : "SIGN UP FOR FAPPY"}
              </button>
            </form>

            {/* Legal Disclaimer matching Image 2 */}
            <p className="text-[11px] text-[var(--muted-text)] leading-relaxed mt-4 text-center">
              By logging in and using Fappy, you agree to our{" "}
              <span className="text-[#00aff0] hover:underline cursor-pointer">
                Terms of Service
              </span>{" "}
              and{" "}
              <span className="text-[#00aff0] hover:underline cursor-pointer">
                Privacy Policy
              </span>
              , and confirm that you are at least 18 years old.
            </p>

            {/* Mode switch */}
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setHeroMode(heroMode === "login" ? "signup" : "login");
                  setHeroLocalError("");
                }}
                className="text-xs text-[#00aff0] hover:underline font-semibold"
              >
                {heroMode === "login"
                  ? "Sign up for Fappy"
                  : "Already have an account? Log in"}
              </button>
            </div>

            {/* Social Buttons matching Image 2 */}
            <div className="flex flex-col gap-2.5 mt-5 pt-4 border-t border-[var(--border-main)]">
              <button
                type="button"
                onClick={() => handleSocialClick("X")}
                className="w-full py-2.5 px-4 rounded-full text-white font-bold text-xs tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                style={{ background: "#00aff0" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span>SIGN IN WITH X</span>
              </button>

              <button
                type="button"
                onClick={() => handleSocialClick("Google")}
                className="w-full py-2.5 px-4 rounded-full text-white font-bold text-xs tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                style={{ background: "#4285f4" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>SIGN IN WITH GOOGLE</span>
              </button>
            </div>
          </>
        )}
      </div>
        </div>
      </section>

      {/* ========================================================
          2. SCROLLABLE POSTS FEED ("Latest featured posts")
             (EXACT MATCH TO USER'S SCREENSHOT IMAGE 2)
         ======================================================== */}
      <section className="max-w-2xl mx-auto w-full px-4 py-8">
        
        {/* Heading matching Image 2 */}
        <div className="mb-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Latest featured posts
          </h2>
        </div>

        {/* Posts Feed */}
        <div className="flex flex-col gap-6">
          {combinedPosts.length === 0 ? (
            <div className="py-12 px-4 text-center text-[var(--muted-text)] text-sm rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)]">
              No featured posts right now. Check back soon!
            </div>
          ) : (
            combinedPosts.map((post) => {
            const postId = post.id;
            const liked = likesState[postId]?.liked ?? false;
            const likeCount = likesState[postId]?.count ?? post.likes ?? post.likeCount ?? 0;
            const authorName = post.authorName || post.creator?.name || "Fappy Creator";
            const authorHandle =
              post.authorHandle ||
              `@${authorName.toLowerCase().replace(/\s+/g, "")}`;
            const time =
              post.timeAgo ||
              (post.createdAt ? new Date(post.createdAt).toLocaleDateString() : "Recently");

            return (
              <article
                key={postId}
                className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] overflow-hidden shadow-sm hover:shadow-md transition"
              >
                {/* Post Header */}
                <div className="p-4 flex items-center justify-between border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-3">
                    {post.avatar ? (
                      <img
                        src={post.avatar}
                        alt={authorName}
                        className="w-11 h-11 rounded-full object-cover shrink-0 ring-1 ring-[var(--border-main)] cursor-pointer"
                        onClick={() => promptAuth("view profile", authorName)}
                      />
                    ) : (
                      <div
                        className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 cursor-pointer"
                        style={{ background: post.avatarBg || "#00aff0" }}
                        onClick={() => promptAuth("view profile", authorName)}
                      >
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15h-2v-6h2v6zm4 0h-2V7h2v10z" />
                        </svg>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-bold text-sm text-[var(--text-primary)] hover:underline cursor-pointer"
                          onClick={() => promptAuth("view profile", authorName)}
                        >
                          {authorName}
                        </span>
                        {(post.verified !== false) && (
                          <span className="w-4 h-4 rounded-full bg-[#00aff0] text-white flex items-center justify-center text-[10px] font-bold">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted-text)]">
                        <span>{authorHandle}</span>
                        <span>•</span>
                        <span>{time}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-1.5"
                    onClick={() => promptAuth("more options", authorName)}
                  >
                    •••
                  </button>
                </div>

                {/* Caption */}
                {post.caption && (
                  <div className="p-4 pt-3 text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                    <p>{post.caption}</p>
                  </div>
                )}

                {/* Post Media */}
                {post.isLocked ? (
                  /* Signature Locked Subscribers-Only Card */
                  <div className="relative w-full aspect-[16/10] bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900 border-y border-[var(--border-main)] flex flex-col items-center justify-center p-6 text-center overflow-hidden">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,175,240,0.12)_0,transparent_70%)] pointer-events-none" />
                    <div className="relative z-10 flex flex-col items-center max-w-sm">
                      <div className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white mb-4 border border-white/20 shadow-xl">
                        <FiLock className="w-6 h-6" />
                      </div>
                      <div className="flex items-center gap-3 text-xs font-semibold text-white/80 bg-black/50 backdrop-blur-sm px-4 py-1.5 rounded-full border border-white/10 mb-5">
                        <span>🖼️ {post.photosCount || 11} Photos</span>
                        <span>•</span>
                        <span>📹 {post.videosCount || 9} Videos</span>
                        <span>•</span>
                        <span>💬 {post.audioCount || 1} Audio</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => promptAuth("subscribe and unlock content", authorName)}
                        className="w-full py-3.5 px-6 rounded-full text-white font-extrabold text-xs sm:text-sm tracking-wider uppercase transition-all shadow-lg cursor-pointer"
                        style={{
                          background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                          boxShadow: "0 4px 18px rgba(0, 175, 240, 0.4)",
                        }}
                      >
                        SUBSCRIBE TO SEE USER&apos;S POSTS
                      </button>
                    </div>
                  </div>
                ) : post.mediaUrl ? (
                  /* Media with Play Overlay (Piper Quinn OFTV post matching Image 2) */
                  <div
                    className="relative w-full aspect-[16/10] bg-neutral-900 overflow-hidden cursor-pointer group"
                    onClick={() => promptAuth("play video", authorName)}
                  >
                    <img
                      src={post.mediaUrl}
                      alt="Post media"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                    {post.hasPlayBtn && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/50 backdrop-blur-md border border-white/40 flex items-center justify-center text-white shadow-2xl group-hover:scale-110 transition-transform">
                          <FiPlay className="w-8 h-8 sm:w-10 sm:h-10 fill-current ml-1" />
                        </div>
                      </div>
                    )}

                    {post.badgeTitle && (
                      <div className="absolute top-4 right-4 text-right">
                        <span className="inline-block text-[10px] sm:text-xs font-black tracking-widest uppercase text-white/90 bg-black/50 backdrop-blur-sm px-2.5 py-1 rounded-md">
                          {post.badgeTitle}
                        </span>
                        <h3 className="text-xl sm:text-2xl font-black italic text-cyan-300 drop-shadow-md">
                          {post.badgeSub?.split("WITH")[0]}
                        </h3>
                        <span className="text-xs sm:text-sm font-bold text-white drop-shadow">
                          WITH {post.badgeSub?.split("WITH")[1]}
                        </span>
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Sub-cards Strip (Piper Quinn & OFTV) matching Image 2 */}
                {post.subCards && post.subCards.length > 0 && (
                  <div className="p-3 bg-[var(--surface-soft)] border-t border-b border-[var(--border-main)] grid grid-cols-2 gap-3">
                    {post.subCards.map((sc, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--surface-main)] border border-[var(--border-main)] hover:border-[#00aff0]/50 transition cursor-pointer"
                        onClick={() => promptAuth("view profile", sc.name)}
                      >
                        {sc.isLogo ? (
                          <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-black text-xs shrink-0 border border-slate-700">
                            {sc.logoText}
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-pink-400">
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
                            <span className="w-3.5 h-3.5 rounded-full bg-[#00aff0] text-white flex items-center justify-center text-[8px] font-bold shrink-0">
                              ✓
                            </span>
                          </div>
                          <span className="text-[11px] text-[#00aff0] font-semibold block truncate">
                            {sc.badge}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Action Row matching Image 2 */}
                <div className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleLike(postId, likeCount, authorName)}
                      className={`flex items-center gap-1.5 transition cursor-pointer ${
                        liked ? "text-red-500 font-bold" : "text-[var(--muted-text)] hover:text-red-500"
                      }`}
                    >
                      <FiHeart className={`w-5 h-5 ${liked ? "fill-current" : ""}`} />
                      <span className="text-xs font-bold">{likeCount} likes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => promptAuth("leave a comment", authorName)}
                      className="flex items-center gap-1.5 text-[var(--muted-text)] hover:text-[#00aff0] transition cursor-pointer"
                    >
                      <FiMessageCircle className="w-5 h-5" />
                      <span className="text-xs font-bold">{post.comments || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => promptAuth("send tip", authorName)}
                      className="flex items-center gap-1 text-xs font-bold text-[var(--muted-text)] hover:text-emerald-400 border border-[var(--border-main)] hover:border-emerald-500/40 px-3 py-1 rounded-full transition cursor-pointer"
                    >
                      <FiDollarSign className="w-3.5 h-3.5" />
                      <span>SEND TIP</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => promptAuth("bookmark this post", authorName)}
                    className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-1 cursor-pointer"
                  >
                    <FiBookmark className="w-5 h-5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
        </div>
      </section>

      {/* ========================================================
          3. CLEAN FOOTER
         ======================================================== */}
      <footer className="w-full border-t border-[var(--border-main)] py-8 px-4 text-center text-xs text-[var(--muted-text)] bg-[var(--surface-main)]">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--text-primary)]">Fappy</span>
            <span>•</span>
            <span>© 2026 Fappy</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[var(--muted-text)]">
            <span className="hover:text-[var(--text-primary)] hover:underline cursor-pointer">Privacy</span>
            <span>•</span>
            <span className="hover:text-[var(--text-primary)] hover:underline cursor-pointer">Terms of Service</span>
            <span>•</span>
            <span className="hover:text-[var(--text-primary)] hover:underline cursor-pointer">Cookie Notice</span>
            <span>•</span>
            <span className="hover:text-[var(--text-primary)] hover:underline cursor-pointer">Help & Support</span>
          </div>
        </div>
      </footer>

      {/* ========================================================
          4. AUTH PROMPT MODAL ("lakin usme login register karne ko bolega")
         ======================================================== */}
      {authModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          onClick={() => setAuthModal({ open: false, action: "", targetName: "" })}
        >
          <div
            className="w-full max-w-md bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-6 sm:p-8 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAuthModal({ open: false, action: "", targetName: "" })}
              className="absolute top-4 right-4 text-[var(--muted-text)] hover:text-[var(--text-primary)] p-2 rounded-full hover:bg-[var(--surface-soft)] transition"
            >
              <FiX className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex flex-col items-center text-center mb-5">
              <div
                className="w-14 h-14 rounded-full flex items-center justify-center text-white mb-3 shadow-lg"
                style={{
                  background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                  boxShadow: "0 6px 18px rgba(0, 175, 240, 0.4)",
                }}
              >
                <FiLock className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-black text-[var(--text-primary)]">
                {authModal.action ? `Sign in to ${authModal.action}` : "Log in to continue"}
              </h3>
              <p className="text-xs text-[var(--muted-text)] mt-1.5 max-w-xs leading-relaxed">
                Join Fappy to like posts, leave comments, send tips, and unlock full access to {authModal.targetName}.
              </p>
            </div>

            {/* Toggle Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] mb-4">
              <button
                type="button"
                onClick={() => {
                  setModalMode("login");
                  setModalError("");
                }}
                className={`py-2 text-xs font-bold rounded-xl transition ${
                  modalMode === "login"
                    ? "bg-[#00aff0] text-white shadow-sm"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalMode("signup");
                  setModalError("");
                }}
                className={`py-2 text-xs font-bold rounded-xl transition ${
                  modalMode === "signup"
                    ? "bg-[#00aff0] text-white shadow-sm"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleModalSubmit} className="flex flex-col gap-3">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium text-center">
                  {modalError}
                </div>
              )}

              {modalMode === "signup" && (
                <input
                  type="text"
                  placeholder="Full Name"
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-xs font-medium focus:outline-none focus:border-[#00aff0] transition"
                  required
                />
              )}

              <input
                type="email"
                placeholder="Email address"
                value={modalEmail}
                onChange={(e) => setModalEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-xs font-medium focus:outline-none focus:border-[#00aff0] transition"
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={modalPassword}
                onChange={(e) => setModalPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-xs font-medium focus:outline-none focus:border-[#00aff0] transition"
                required
              />

              {modalMode === "signup" && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModalRole("fan")}
                    className={`py-1.5 px-3 rounded-xl border text-[11px] font-bold transition ${
                      modalRole === "fan"
                        ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                        : "border-[var(--border-main)] text-[var(--muted-text)]"
                    }`}
                  >
                    Fan (Viewer)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalRole("creator")}
                    className={`py-1.5 px-3 rounded-xl border text-[11px] font-bold transition ${
                      modalRole === "creator"
                        ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                        : "border-[var(--border-main)] text-[var(--muted-text)]"
                    }`}
                  >
                    Creator
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-full text-white font-extrabold text-xs tracking-wider uppercase transition-all shadow-md cursor-pointer disabled:opacity-50 mt-1"
                style={{
                  background: "#00aff0",
                  boxShadow: "0 4px 14px rgba(0, 175, 240, 0.4)",
                }}
              >
                {authLoading
                  ? "Processing..."
                  : modalMode === "login"
                  ? "LOG IN"
                  : "SIGN UP FOR FAPPY"}
              </button>
            </form>

            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={scrollToHeroAuth}
                className="text-xs text-[#00aff0] hover:underline font-semibold"
              >
                Or scroll up to full login form ↑
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          5. STICKY FLOATING BOTTOM BAR WHEN SCROLLED
         ======================================================== */}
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
                FP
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
                onClick={scrollToHeroAuth}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-full text-xs font-bold border border-[var(--border-main)] hover:bg-[var(--surface-soft)] text-[var(--text-primary)] transition cursor-pointer"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={scrollToHeroAuth}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-full text-xs font-bold text-white transition-all shadow-md cursor-pointer"
                style={{
                  background: "#00aff0",
                }}
              >
                Sign Up
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

export default LandingPage;
