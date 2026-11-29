import { Link } from "react-router-dom";
import { FiArrowRight, FiCheckCircle, FiDollarSign, FiRadio, FiShield, FiVideo } from "react-icons/fi";

function CreatorCTA() {
  return (
    <section id="creators-cta" className="py-12 lg:py-16">
      <div className="relative rounded-3xl overflow-hidden border border-purple-500/30 bg-gradient-to-br from-[#1c1d2b] via-[#1a1c2b] to-[#12131f] p-8 sm:p-12 lg:p-16 shadow-2xl">
        {/* Glow ambient background effects */}
        <div
          className="absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-25 pointer-events-none"
          style={{ background: "radial-gradient(circle, #d16bff 0%, transparent 70%)" }}
        />
        <div
          className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full blur-3xl opacity-20 pointer-events-none"
          style={{ background: "radial-gradient(circle, #8d5bff 0%, transparent 70%)" }}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Text & CTAs */}
          <div className="lg:col-span-8 flex flex-col items-start text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-pink-500/10 text-pink-400 border border-pink-500/20 mb-4">
              <FiDollarSign className="w-3.5 h-3.5" />
              <span>For Creators & Influencers</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight mb-4">
              Turn Your Passion & Content Into a{" "}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: "linear-gradient(90deg, #d16bff 0%, #8d5bff 100%)" }}
              >
                Thriving Business
              </span>
            </h2>

            <p className="text-sm sm:text-base text-[var(--muted-text)] max-w-2xl mb-8 leading-relaxed">
              Monetize through platform subscriptions, paid 1-on-1 private video calls, and virtual live stream gifts. Retain your earnings with transparent payouts, zero setup fees, and total creative ownership.
            </p>

            {/* Feature Bullets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8 w-full max-w-xl text-xs sm:text-sm text-[var(--text-primary)]">
              <div className="flex items-center gap-2.5">
                <FiCheckCircle className="text-emerald-400 w-4 h-4 shrink-0" />
                <span>Custom call rates (points per minute)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <FiCheckCircle className="text-emerald-400 w-4 h-4 shrink-0" />
                <span>Live broadcasts with virtual gift tipping</span>
              </div>
              <div className="flex items-center gap-2.5">
                <FiCheckCircle className="text-emerald-400 w-4 h-4 shrink-0" />
                <span>Paywalled post galleries for subscribers</span>
              </div>
              <div className="flex items-center gap-2.5">
                <FiCheckCircle className="text-emerald-400 w-4 h-4 shrink-0" />
                <span>Fast, automated weekly earnings payouts</span>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full sm:w-auto">
              <Link
                to="/signup"
                state={{ role: "creator" }}
                className="btn primary text-sm sm:text-base font-semibold px-8 py-3.5 rounded-xl shadow-lg shadow-purple-500/25 hover:opacity-95 active:scale-95 transition flex items-center justify-center gap-2"
              >
                <span>Become a Creator</span>
                <FiArrowRight className="w-4 h-4" />
              </Link>

              <Link
                to="/login"
                className="btn secondary text-sm sm:text-base font-semibold px-6 py-3.5 rounded-xl border border-[var(--border-main)] hover:border-purple-400 active:scale-95 transition text-center"
              >
                Creator Login
              </Link>
            </div>
          </div>

          {/* Right Floating Stat Cards */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="p-5 rounded-2xl bg-[var(--surface-main)]/80 backdrop-blur-md border border-[var(--border-main)] hover:border-purple-500/40 hover:scale-[1.02] transition-all duration-300 shadow-lg flex items-center gap-4 cursor-default">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
                <FiVideo className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-bold text-white block">1:1 Video Calls</span>
                <span className="text-xs text-[var(--muted-text)]">Charge by the minute directly to fan wallets</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--surface-main)]/80 backdrop-blur-md border border-[var(--border-main)] hover:border-pink-500/40 hover:scale-[1.02] transition-all duration-300 shadow-lg flex items-center gap-4 cursor-default">
              <div className="w-12 h-12 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400 shrink-0">
                <FiRadio className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-bold text-white block">Interactive Live</span>
                <span className="text-xs text-[var(--muted-text)]">30-sec free preview converts fans automatically</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--surface-main)]/80 backdrop-blur-md border border-[var(--border-main)] hover:border-emerald-500/40 hover:scale-[1.02] transition-all duration-300 shadow-lg flex items-center gap-4 cursor-default">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                <FiShield className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-bold text-white block">Verified Payouts</span>
                <span className="text-xs text-[var(--muted-text)]">Admin-backed direct earnings settlement</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default CreatorCTA;
