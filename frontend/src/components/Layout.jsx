import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../features/auth/authSlice";
import { startTopUpPayment } from "../features/wallet/walletSlice";
import { toastShown } from "../features/ui/toastSlice";
import logo from '../assets/videoLogo.png'
import { FiMenu, FiSearch, FiX } from "react-icons/fi";
import {
  IoHome,
  IoHomeOutline,
  IoPeople,
  IoPeopleOutline,
  IoWallet,
  IoWalletOutline,
  IoGrid,
  IoGridOutline,
  IoChatbubbleEllipses,
  IoChatbubbleEllipsesOutline,
  IoCall,
  IoCallOutline,
  IoVideocam,
  IoPlayCircle,
} from "react-icons/io5";

const THEME_STORAGE_KEY = "creatorhub-theme";

const getInitialTheme = () => {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme === "light" || savedTheme === "dark") {
    return savedTheme;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  return prefersDark ? "dark" : "light";
};

function Layout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token } = useSelector((state) => state.auth);
  // Total unread DM count across all conversations — drives the Messages badge.
  const totalUnread = useSelector((state) =>
    Object.values(state.dms.unreadByConversationId).reduce((sum, n) => sum + (n || 0), 0)
  );
  const activeCall = useSelector((state) => state.calls.activeCall);
  const { balance, loading: walletLoading, lowBalance } = useSelector((state) => state.wallet);
  const [theme, setTheme] = useState(getInitialTheme);
  const [profilePanel, setProfilePanel] = useState({ open: false, atPath: "" });
  const [guestMobileNavOpen, setGuestMobileNavOpen] = useState(false);
  const isAuthPage =
    (location.pathname === "/login" || location.pathname === "/signup") && !token;
  const isCreator = user?.role?.toLowerCase() === "creator";
  const isAdmin = user?.role?.toLowerCase() === "admin";
  const isAdminPage = location.pathname.startsWith("/admin");
  const profileOpen = profilePanel.open && profilePanel.atPath === location.pathname;
  const isHomePage = (location.pathname === "/" && token) || location.pathname === "/home";
  // Hide the mobile bottom nav on public creator profiles, admin pages, Home page, and during active calls.
  const hideMobileNav =
    location.pathname.startsWith("/creators/") ||
    isAdmin ||
    isAdminPage ||
    isHomePage ||
    Boolean(activeCall);
  const isLandingPage = location.pathname === "/";
  const homePath = token
    ? isAdmin
      ? "/admin"
      : isCreator
      ? "/creator"
      : "/"
    : "/";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const handleSync = (e) => {
      const nextTheme =
        e?.detail ||
        document.documentElement.getAttribute("data-theme") ||
        localStorage.getItem(THEME_STORAGE_KEY) ||
        "dark";
      if (nextTheme && nextTheme !== theme) {
        setTheme(nextTheme);
      }
    };
    window.addEventListener("creatorhub-theme-change", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("creatorhub-theme-change", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [theme]);

  useEffect(() => {
    setGuestMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setProfilePanel({ open: false, atPath: "" });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [profileOpen]);

  const handleLogout = () => {
    dispatch(logout());
    navigate("/", { replace: true });
  };

  const handleThemeToggle = () => {
    setTheme((prevTheme) => {
      const next = prevTheme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      localStorage.setItem(THEME_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent("creatorhub-theme-change", { detail: next }));
      return next;
    });
  };

  // Real top-up: create a Jetpe order and redirect to the hosted pay page. On
  // return, /payment/verify confirms the order and credits the wallet.
  const handleTopUp = () => {
    if (walletLoading) return;

    const pointsInput = window.prompt("How many points would you like to add? (1 point = ₹1)", "100");
    if (pointsInput == null) return;
    const points = Number.parseInt(pointsInput, 10);
    if (!Number.isInteger(points) || points <= 0) {
      dispatch(toastShown({ type: "error", message: "Enter a positive whole number of points." }));
      return;
    }

    // Jetpe (UPI) requires the payer's 10-digit mobile number.
    const mobile = (window.prompt("Enter your 10-digit mobile number for the payment", "") || "").trim();
    if (!/^\d{10}$/.test(mobile)) {
      dispatch(toastShown({ type: "error", message: "A valid 10-digit mobile number is required." }));
      return;
    }

    dispatch(startTopUpPayment({ points, mobile }))
      .unwrap()
      .then(({ paymentUrl, orderId }) => {
        // Stash the order so /payment/verify can recover it even if the gateway
        // strips our query params on redirect.
        sessionStorage.setItem("pending_topup_order", orderId);
        window.location.assign(paymentUrl);
      })
      .catch((err) =>
        dispatch(toastShown({ type: "error", message: typeof err === "string" ? err : "Could not start payment" }))
      );
  };

  const profilePath = isCreator ? "/creator/profile" : "/fan/profile";
  const openProfilePanel = () => setProfilePanel({ open: true, atPath: location.pathname });
  const closeProfilePanel = () => setProfilePanel({ open: false, atPath: "" });

  const avatarSrc =
    user?.avatarUrl ||
    user?.profilePicture ||
    `https://ui-avatars.com/api/?name=${user?.name || "U"}&background=random`;

  if (isAuthPage) {
    return (
      <main className="page-wrap auth-wrap">
        <button type="button" className="theme-toggle auth-theme-toggle" onClick={handleThemeToggle}>
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </button>
        <Outlet />
      </main>
    );
  }

  return (
    <>
      {(!isLandingPage || token) && (
        <header className="shadow-[0_2px_4px_#ccc] sticky top-0 z-30 bg-[var(--surface-main)]/95 backdrop-blur-md border-b border-[var(--border-main)]">
        <div className="max-w-[1350px] mx-auto flex items-center justify-between h-[64px] px-3 sm:px-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = "/";
            }}
            className="brand-logo shrink-0 flex items-center cursor-pointer transition-opacity hover:opacity-90"
            aria-label="Fappy"
          >
            <div className="h-[46px] flex items-center">
              <img
                src={logo}
                alt="Fappy Logo"
                className="h-9 sm:h-10 w-auto object-contain"
              />
            </div>
          </a>

          {/* Navigation Links */}
          {token ? (
            <div className="hidden md:block">
              {isAdmin ? (
                <div className="centerNavLink h-full">
                  <NavLink to="/admin" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Dashboard</NavLink>
                  <NavLink to="/admin/users" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Users</NavLink>
                  <NavLink to="/admin/creators" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Creators</NavLink>
                  <NavLink to="/admin/calls" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Calls</NavLink>
                  <NavLink to="/admin/transactions" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Transactions</NavLink>
                  <NavLink to="/admin/payouts" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Payouts</NavLink>
                  <NavLink to="/admin/moderation" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Moderation</NavLink>
                </div>
              ) : isCreator ? (
                <div className="centerNavLink h-full">
                  <NavLink to="/creator" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Dashboard</NavLink>
                  <NavLink to="/creator/posts" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Posts</NavLink>
                  <NavLink to="/creator/followers" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Followers</NavLink>
                  <NavLink to="/creator/live" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Go Live</NavLink>
                  <NavLink to="/creator/wallet" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Wallet</NavLink>
                </div>
              ) : (
                <div className="centerNavLink h-full">
                  <NavLink to="/" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Home</NavLink>
                  <NavLink to="/fan/feed" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Feed</NavLink>
                  <NavLink to="/fan/following" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Following</NavLink>
                  <NavLink to="/fan/online" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Creators</NavLink>
                  <NavLink to="/fan/live" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Live stream</NavLink>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-6 text-sm font-semibold">
              <a href="#discover" className="hover:text-purple-400 transition">
                Discover
              </a>
              <a href="#how-it-works" className="hover:text-purple-400 transition">
                How It Works
              </a>
              <a href="#creators-cta" className="hover:text-purple-400 transition">
                For Creators
              </a>
              <a
                href="#discover"
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--border-input)] bg-[var(--surface-input)] text-xs text-[var(--muted-text)] hover:border-purple-400 hover:text-[var(--text-primary)] transition shadow-sm"
              >
                <FiSearch className="w-3.5 h-3.5 text-purple-400" />
                <span>Search creators...</span>
              </a>
            </div>
          )}

          <nav className="nav-links flex items-center gap-3">
            {!token && (
              <>
                <NavLink
                  to="/login"
                  className="text-sm font-semibold px-3 py-1.5 rounded-lg hover:text-purple-300 transition"
                >
                  Login
                </NavLink>
                <NavLink
                  to="/signup"
                  className="btn primary text-sm font-semibold px-4 py-1.5 rounded-xl shadow-md shadow-purple-500/15"
                >
                  Sign Up
                </NavLink>

                {/* Mobile Hamburger for Visitors */}
                <button
                  type="button"
                  onClick={() => setGuestMobileNavOpen((prev) => !prev)}
                  className="lg:hidden p-2 rounded-xl border border-[var(--border-main)] text-[var(--text-primary)] hover:bg-[var(--surface-soft)] ml-1"
                  aria-label="Toggle navigation menu"
                >
                  {guestMobileNavOpen ? <FiX className="w-5 h-5" /> : <FiMenu className="w-5 h-5" />}
                </button>
              </>
            )}
            
            {token && (
              <div className="header-actions">
                {isAdmin ? (
                  <div
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-purple-500/40 bg-purple-500/10 text-purple-300 text-xs font-bold tracking-wide"
                    title="Administrator Privileges Active"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>ADMIN</span>
                  </div>
                ) : (
                  <div
                    className={`wallet-badge${lowBalance ? " wallet-badge--low" : ""}`}
                    title={lowBalance ? "Low balance — top up to keep calls going" : "Wallet Balance"}
                  >
                    <span className="wallet-balance">{balance} pts</span>
                    <button
                      className="wallet-add-btn"
                      type="button"
                      onClick={handleTopUp}
                      disabled={walletLoading}
                      title="Add points"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="header-avatar-btn"
                  onClick={openProfilePanel}
                  aria-label="Open profile menu"
                  aria-expanded={profileOpen}
                >
                  <img
                    src={avatarSrc}
                    alt=""
                    className="header-avatar"
                    onError={(e) => {
                      e.target.src = `https://ui-avatars.com/api/?name=${user?.name || "U"}&background=random`;
                    }}
                  />
                </button>
              </div>
            )}
          </nav>
        </div>

        {/* Mobile Dropdown for Unauthenticated Visitors */}
        {!token && guestMobileNavOpen && (
          <div className="lg:hidden border-t border-[var(--border-main)] bg-[var(--surface-main)] p-4 flex flex-col gap-3 shadow-xl">
            <a
              href="#discover"
              onClick={() => setGuestMobileNavOpen(false)}
              className="text-sm font-semibold py-2 px-3 rounded-lg hover:bg-[var(--surface-soft)] transition"
            >
              Discover Creators
            </a>
            <a
              href="#how-it-works"
              onClick={() => setGuestMobileNavOpen(false)}
              className="text-sm font-semibold py-2 px-3 rounded-lg hover:bg-[var(--surface-soft)] transition"
            >
              How It Works
            </a>
            <a
              href="#creators-cta"
              onClick={() => setGuestMobileNavOpen(false)}
              className="text-sm font-semibold py-2 px-3 rounded-lg hover:bg-[var(--surface-soft)] transition"
            >
              For Creators
            </a>
            <div className="pt-2 border-t border-[var(--border-main)] flex items-center gap-3">
              <NavLink
                to="/login"
                onClick={() => setGuestMobileNavOpen(false)}
                className="btn secondary w-full text-center text-sm font-semibold py-2.5 rounded-xl"
              >
                Login
              </NavLink>
              <NavLink
                to="/signup"
                onClick={() => setGuestMobileNavOpen(false)}
                className="btn primary w-full text-center text-sm font-semibold py-2.5 rounded-xl"
              >
                Sign Up
              </NavLink>
            </div>
          </div>
        )}
      </header>
      )}

      {profileOpen && (
        <div className="profile-panel-overlay" onClick={closeProfilePanel} aria-hidden="true" />
      )}
      <aside className={`profile-panel${profileOpen ? " open" : ""}`} aria-hidden={!profileOpen}>
        <div className="profile-panel-header">
          <h2 className="profile-panel-title">Account</h2>
          <button
            type="button"
            className="profile-panel-close"
            onClick={closeProfilePanel}
            aria-label="Close profile menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="profile-panel-user">
          <img
            src={avatarSrc}
            alt=""
            className="profile-panel-avatar"
            onError={(e) => {
              e.target.src = `https://ui-avatars.com/api/?name=${user?.name || "U"}&background=random`;
            }}
          />
          <div className="profile-panel-user-info">
            <span className="profile-panel-name">{user?.name || "User"}</span>
            <span className="profile-panel-email">{user?.email || ""}</span>
            <span className="profile-panel-role">{isAdmin ? "Administrator" : isCreator ? "Creator" : "Fan"}</span>
          </div>
        </div>

        <nav className="profile-panel-nav">
          {isAdmin ? (
            <>
              <NavLink to="/admin" end className="profile-panel-link" onClick={closeProfilePanel}>Dashboard</NavLink>
              <NavLink to="/admin/users" className="profile-panel-link" onClick={closeProfilePanel}>Users</NavLink>
              <NavLink to="/admin/creators" className="profile-panel-link" onClick={closeProfilePanel}>Creators</NavLink>
              <NavLink to="/admin/calls" className="profile-panel-link" onClick={closeProfilePanel}>Calls Monitoring</NavLink>
              <NavLink to="/admin/transactions" className="profile-panel-link" onClick={closeProfilePanel}>Transactions</NavLink>
              <NavLink to="/admin/payouts" className="profile-panel-link" onClick={closeProfilePanel}>Payouts</NavLink>
              <NavLink to="/admin/moderation" className="profile-panel-link" onClick={closeProfilePanel}>Moderation & Reports</NavLink>
              <NavLink to="/admin/audit" className="profile-panel-link" onClick={closeProfilePanel}>Audit Log</NavLink>
              <NavLink to="/admin/settings" className="profile-panel-link" onClick={closeProfilePanel}>Settings</NavLink>
            </>
          ) : isCreator ? (
            <>
              <NavLink to="/creator" end className="profile-panel-link" onClick={closeProfilePanel}>Dashboard</NavLink>
              <NavLink to="/creator/posts" className="profile-panel-link" onClick={closeProfilePanel}>Posts</NavLink>
              <NavLink to="/creator/followers" className="profile-panel-link" onClick={closeProfilePanel}>Followers</NavLink>
              <NavLink to="/creator/live" className="profile-panel-link" onClick={closeProfilePanel}>Go Live</NavLink>
              <NavLink to="/creator/wallet" className="profile-panel-link" onClick={closeProfilePanel}>Wallet</NavLink>
              <NavLink to="/creator/calls" className="profile-panel-link" onClick={closeProfilePanel}>Call History</NavLink>
              <NavLink to={profilePath} className="profile-panel-link" onClick={closeProfilePanel}>Edit Profile</NavLink>
            </>
          ) : (
            <>
              <NavLink to="/fan" end className="profile-panel-link" onClick={closeProfilePanel}>Home</NavLink>
              <NavLink to="/fan/feed" className="profile-panel-link" onClick={closeProfilePanel}>Feed</NavLink>
              <NavLink to="/fan/following" className="profile-panel-link" onClick={closeProfilePanel}>Following</NavLink>
              <NavLink to="/fan/online" className="profile-panel-link" onClick={closeProfilePanel}>Creators</NavLink>
              <NavLink to="/fan/live" className="profile-panel-link" onClick={closeProfilePanel}>Live stream</NavLink>
              <NavLink to="/fan/subscription" className="profile-panel-link" onClick={closeProfilePanel}>Subscription</NavLink>
              <NavLink to="/fan/calls" className="profile-panel-link" onClick={closeProfilePanel}>Call History</NavLink>
              <NavLink to={profilePath} className="profile-panel-link" onClick={closeProfilePanel}>My Profile</NavLink>
            </>
          )}
        </nav>

        <div className="profile-panel-footer">
          <button type="button" className="profile-panel-action" onClick={handleThemeToggle}>
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button
            type="button"
            className="profile-panel-action profile-panel-logout"
            onClick={() => {
              closeProfilePanel();
              handleLogout();
            }}
          >
            Log out
          </button>
        </div>
      </aside>

      <main className={`page-wrap w-full ${isLandingPage ? "max-w-full px-0 pb-0" : isAdminPage ? "max-w-[1550px] px-2 sm:px-4 pb-24 md:pb-0" : "max-w-[1350px] px-3 sm:px-6 pb-24 md:pb-0"} mx-auto`}>
        <Outlet />
      </main>

      {token && !hideMobileNav && (
        <nav className="mobile-bottom-nav md:hidden" aria-label="Primary">
          <div className="mobile-bottom-nav__bar">
            {isCreator ? (
              <>
                <MobileNavItem
                  to="/creator"
                  end
                  label="Dashboard"
                  icon={<IoGridOutline />}
                  activeIcon={<IoGrid />}
                />
                <MobileNavItem
                  to="/creator/wallet"
                  label="Wallet"
                  icon={<IoWalletOutline />}
                  activeIcon={<IoWallet />}
                />
                <MobileNavCenter to="/creator/live" label="Go Live" icon={<IoVideocam />} />
                <MobileNavItem
                  to="/creator/calls"
                  label="Calls"
                  icon={<IoCallOutline />}
                  activeIcon={<IoCall />}
                />
                <MobileNavProfile avatarSrc={avatarSrc} onClick={openProfilePanel} name={user?.name} />
              </>
            ) : (
              <>
                <MobileNavItem
                  to="/fan"
                  end
                  label="Home"
                  icon={<IoHomeOutline />}
                  activeIcon={<IoHome />}
                />
                <MobileNavItem
                  to="/fan/online"
                  label="Creators"
                  icon={<IoPeopleOutline />}
                  activeIcon={<IoPeople />}
                />
                {/* "Live" not "Live stream" — the bottom-nav labels sit under
                    an icon in a fifth of the screen width and would wrap. */}
                <MobileNavCenter to="/fan/live" label="Live" icon={<IoPlayCircle />} />
                <MobileNavItem
                  to="/messages"
                  label="Chats"
                  icon={<IoChatbubbleEllipsesOutline />}
                  activeIcon={<IoChatbubbleEllipses />}
                  badge={totalUnread}
                />
                <MobileNavProfile avatarSrc={avatarSrc} onClick={openProfilePanel} name={user?.name} />
              </>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

function MobileNavItem({ to, end, label, icon, activeIcon, badge }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `mobile-nav-item${isActive ? " is-active" : ""}`}
    >
      {({ isActive }) => (
        <>
          <span className="mobile-nav-item__icon">
            {isActive ? activeIcon || icon : icon}
            {badge > 0 && (
              <span className="mobile-nav-item__badge">{badge > 99 ? "99+" : badge}</span>
            )}
          </span>
          <span className="mobile-nav-item__label">{label}</span>
        </>
      )}
    </NavLink>
  );
}

function MobileNavCenter({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => `mobile-nav-center${isActive ? " is-active" : ""}`}
      aria-label={label}
    >
      <span className="mobile-nav-center__btn">{icon}</span>
      <span className="mobile-nav-center__label">{label}</span>
    </NavLink>
  );
}

function MobileNavProfile({ avatarSrc, onClick, name }) {
  return (
    <button type="button" className="mobile-nav-item" onClick={onClick} aria-label="Open profile menu">
      <span className="mobile-nav-item__icon">
        <img
          src={avatarSrc}
          alt=""
          className="mobile-nav-item__avatar"
          onError={(e) => {
            e.target.src = `https://ui-avatars.com/api/?name=${name || "U"}&background=random`;
          }}
        />
      </span>
      <span className="mobile-nav-item__label">Profile</span>
    </button>
  );
}

export default Layout;
