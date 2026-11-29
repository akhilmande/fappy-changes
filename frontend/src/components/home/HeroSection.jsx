import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { loginUser, signupUser } from "../../features/auth/authSlice";
import { toastShown } from "../../features/ui/toastSlice";
import logo from "../../assets/videoLogo.png";

function HeroSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading: authLoading, error: authError } = useSelector((state) => state.auth);

  const [mode, setMode] = useState("login"); // 'login' | 'signup'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("fan"); // 'fan' | 'creator'
  const [localError, setLocalError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");

    if (!email.trim() || !password) {
      setLocalError("Please enter both email and password.");
      return;
    }

    if (mode === "signup" && !name.trim()) {
      setLocalError("Please enter your name.");
      return;
    }

    try {
      if (mode === "login") {
        const result = await dispatch(loginUser({ email: email.trim(), password })).unwrap();
        dispatch(toastShown({ type: "success", message: `Welcome back, ${result.user?.name || "User"}!` }));
        if (result.user?.role === "admin") navigate("/admin");
        else navigate("/");
      } else {
        const result = await dispatch(
          signupUser({
            name: name.trim(),
            email: email.trim(),
            password,
            role,
          })
        ).unwrap();
        dispatch(toastShown({ type: "success", message: "Account created successfully!" }));
        navigate("/");
      }
    } catch (err) {
      setLocalError(typeof err === "string" ? err : "Authentication failed. Please check credentials.");
    }
  };

  const handleSocialClick = (provider) => {
    dispatch(
      toastShown({
        type: "info",
        message: `${provider} login is coming soon. Please sign in with email.`,
      })
    );
  };

  return (
    <section className="relative overflow-hidden mb-8 lg:mb-12 mt-2">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border border-[var(--border-main)]">
        {/* Left Side: OnlyFans Cyan Banner (#00aff0) */}
        <div
          className="lg:col-span-7 relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 min-h-[380px] lg:min-h-[520px] text-white overflow-hidden"
          style={{
            background: "linear-gradient(145deg, #009de0 0%, #00aff0 50%, #00c0ff 100%)",
          }}
        >
          {/* Subtle stylized background watermark pattern */}
          <div className="absolute -right-16 -bottom-16 w-96 h-96 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute top-1/2 left-1/3 w-80 h-80 rounded-full bg-white/5 blur-3xl pointer-events-none" />

          {/* Top Brand Logo */}
          <div className="relative z-10 flex items-center">
            <img
              src={logo}
              alt="Fappy"
              className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_4px_16px_rgba(0,0,0,0.35)]"
            />
          </div>

          {/* Center Main Headline */}
          <div className="relative z-10 my-auto py-8">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-[1.18] tracking-tight max-w-lg drop-shadow-sm">
              Sign up to support your favorite creators
            </h1>
            <p className="mt-4 text-base sm:text-lg text-white/90 max-w-md font-medium leading-relaxed">
              Unlock exclusive videos, live streams, and direct 1-on-1 private calls with verified creators worldwide.
            </p>
          </div>

          {/* Bottom Trust Tags */}
          <div className="relative z-10 flex items-center gap-6 text-xs sm:text-sm text-white/80 font-medium pt-4 border-t border-white/20">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              Live Streams Daily
            </span>
            <span>•</span>
            <span>Instant Top-Up (₹1 = 1 pt)</span>
            <span>•</span>
            <span>100% Secure WebRTC</span>
          </div>
        </div>

        {/* Right Side: Interactive Auth Card (Log in / Sign up) */}
        <div className="lg:col-span-5 bg-[var(--surface-main)] p-6 sm:p-10 flex flex-col justify-center">
          {/* Header Tab Toggle */}
          <div className="flex items-center justify-between border-b border-[var(--border-main)] pb-3 mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
              {mode === "login" ? "Log in" : "Sign up"}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setLocalError("");
                }}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                  mode === "login"
                    ? "bg-[#00aff0] text-white shadow-sm"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setLocalError("");
                }}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                  mode === "signup"
                    ? "bg-[#00aff0] text-white shadow-sm"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sign Up
              </button>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {localError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
                {localError}
              </div>
            )}
            {authError && !localError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
                {authError}
              </div>
            )}

            {mode === "signup" && (
              <div>
                <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="Your Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm font-medium"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
                Email
              </label>
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm font-medium"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider">
                  Password
                </label>
                {mode === "login" && (
                  <Link
                    to="/login"
                    className="text-xs text-[#00aff0] hover:underline font-semibold"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)]/50 focus:outline-none focus:border-[#00aff0] transition text-sm font-medium"
                required
              />
            </div>

            {mode === "signup" && (
              <div className="pt-1">
                <label className="block text-xs font-bold text-[var(--muted-text)] uppercase tracking-wider mb-1.5">
                  Account Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole("fan")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      role === "fan"
                        ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                        : "border-[var(--border-main)] text-[var(--muted-text)] hover:bg-[var(--surface-soft)]"
                    }`}
                  >
                    <span>Fan (Viewer)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("creator")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      role === "creator"
                        ? "border-[#00aff0] bg-[#00aff0]/15 text-[#00aff0]"
                        : "border-[var(--border-main)] text-[var(--muted-text)] hover:bg-[var(--surface-soft)]"
                    }`}
                  >
                    <span>Creator</span>
                  </button>
                </div>
              </div>
            )}

            {/* Submit Button in OnlyFans Cyan Style */}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full mt-2 py-3 rounded-full text-white font-bold text-sm tracking-wide transition-all shadow-md cursor-pointer disabled:opacity-50"
              style={{
                background: "linear-gradient(135deg, #00aff0 0%, #009de0 100%)",
                boxShadow: "0 4px 14px rgba(0, 175, 240, 0.35)",
              }}
            >
              {authLoading
                ? "Processing..."
                : mode === "login"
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

          {/* Switch link */}
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setLocalError("");
              }}
              className="text-xs text-[#00aff0] hover:underline font-semibold"
            >
              {mode === "login"
                ? "Sign up for Fappy"
                : "Already have an account? Log in"}
            </button>
          </div>

          {/* Social Sign-in Buttons matching Image 2 */}
          <div className="flex flex-col gap-2.5 mt-5 pt-4 border-t border-[var(--border-main)]">
            <button
              type="button"
              onClick={() => handleSocialClick("X")}
              className="w-full py-2.5 px-4 rounded-full text-white font-bold text-xs tracking-wider transition-all flex items-center justify-center gap-2"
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
              className="w-full py-2.5 px-4 rounded-full text-white font-bold text-xs tracking-wider transition-all flex items-center justify-center gap-2"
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
        </div>
      </div>
    </section>
  );
}

export default HeroSection;
