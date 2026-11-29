import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import logo from "../assets/videoLogo.png";
import { FiGithub, FiInstagram, FiMail, FiTwitter, FiYoutube } from "react-icons/fi";

function Footer() {
  const { user, token } = useSelector((state) => state.auth);
  const homePath = token
    ? user?.role === "admin"
      ? "/admin"
      : user?.role === "creator"
      ? "/creator"
      : "/fan"
    : "/";

  return (
    <footer className="w-full border-t border-[var(--border-main)] bg-[var(--surface-soft)] mt-16 pt-14 pb-12">
      <div className="max-w-[1350px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
          {/* Brand Info */}
          <div className="lg:col-span-2 flex flex-col items-start">
            <Link to="/" className="brand-logo mb-4 flex items-center cursor-pointer transition-opacity hover:opacity-90" aria-label="Fappy">
              <img
                src={logo}
                alt="Fappy Logo"
                className="h-9 w-auto object-contain"
              />
            </Link>

            <p className="text-sm text-[var(--muted-text)] leading-relaxed max-w-sm mb-6">
              The modern creator subscription and live interaction platform. Empowering creators to build sustainable businesses through subscriptions, 1:1 calls, and live broadcasts.
            </p>

            {/* Social Links */}
            <div className="flex items-center gap-3">
              <a
                href="https://twitter.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Twitter"
                className="w-9 h-9 rounded-lg bg-[var(--surface-main)] border border-[var(--border-main)] flex items-center justify-center text-[var(--muted-text)] hover:text-white hover:border-purple-400 transition"
              >
                <FiTwitter className="w-4 h-4" />
              </a>
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="w-9 h-9 rounded-lg bg-[var(--surface-main)] border border-[var(--border-main)] flex items-center justify-center text-[var(--muted-text)] hover:text-white hover:border-purple-400 transition"
              >
                <FiInstagram className="w-4 h-4" />
              </a>
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                aria-label="YouTube"
                className="w-9 h-9 rounded-lg bg-[var(--surface-main)] border border-[var(--border-main)] flex items-center justify-center text-[var(--muted-text)] hover:text-white hover:border-purple-400 transition"
              >
                <FiYoutube className="w-4 h-4" />
              </a>
              <a
                href="mailto:support@fappy.com"
                aria-label="Contact Email"
                className="w-9 h-9 rounded-lg bg-[var(--surface-main)] border border-[var(--border-main)] flex items-center justify-center text-[var(--muted-text)] hover:text-white hover:border-purple-400 transition"
              >
                <FiMail className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Column 1: Explore */}
          <div>
            <h4 className="font-semibold text-sm text-[var(--text-primary)] mb-4">
              Explore
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--muted-text)]">
              <li>
                <a href="#discover" className="hover:text-purple-400 transition">
                  Discover Creators
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-purple-400 transition">
                  How It Works
                </a>
              </li>
              <li>
                <Link to="/signup" className="hover:text-purple-400 transition">
                  Trending Posts
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-purple-400 transition">
                  Live Streams
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Creators */}
          <div>
            <h4 className="font-semibold text-sm text-[var(--text-primary)] mb-4">
              Creators
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--muted-text)]">
              <li>
                <Link to="/signup" state={{ role: "creator" }} className="hover:text-purple-400 transition">
                  Become a Creator
                </Link>
              </li>
              <li>
                <a href="#creators-cta" className="hover:text-purple-400 transition">
                  Monetization & Rates
                </a>
              </li>
              <li>
                <Link to="/login" className="hover:text-purple-400 transition">
                  Creator Login
                </Link>
              </li>
              <li>
                <span className="text-purple-400 font-medium">Weekly Direct Payouts</span>
              </li>
            </ul>
          </div>

          {/* Column 3: Company & Legal */}
          <div>
            <h4 className="font-semibold text-sm text-[var(--text-primary)] mb-4">
              Company & Legal
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--muted-text)]">
              <li>
                <Link to="/login" className="hover:text-purple-400 transition">
                  About Fappy
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-purple-400 transition">
                  Help Center & FAQs
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-purple-400 transition">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-purple-400 transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <a href="mailto:support@fappy.com" className="hover:text-purple-400 transition">
                  Contact Support
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Age Disclaimer */}
        <div className="pt-8 border-t border-[var(--border-main)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--muted-text)]">
          <p>© {new Date().getFullYear()} Fappy Platform. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span className="px-2 py-0.5 rounded border border-[var(--border-main)] text-[10px] font-bold">
              18+ ONLY
            </span>
            <span>All models and creators are verified adults (18+).</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
