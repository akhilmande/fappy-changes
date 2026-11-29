import { useState, useEffect } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FiHome,
  FiCompass,
  FiMessageSquare,
  FiBell,
  FiBookmark,
  FiUser,
  FiSettings,
  FiLogOut,
  FiPlus,
  FiCheck,
  FiSun,
  FiMoon,
} from "react-icons/fi";
import { IoWalletOutline } from "react-icons/io5";
import { logout } from "../../features/auth/authSlice";

function HomeSidebar({
  activeNav = "home",
  onNavClick,
  onCreatePostClick,
  bookmarkCount = 0,
  notificationCount = 0,
}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { balance } = useSelector((state) => state.wallet);

  // Unread DMs count from Redux store
  const totalUnread = useSelector((state) =>
    Object.values(state.dms.unreadByConversationId || {}).reduce(
      (sum, n) => sum + (n || 0),
      0
    )
  );

  const [currentTheme, setCurrentTheme] = useState(() => {
    return document.documentElement.getAttribute("data-theme") || "dark";
  });

  useEffect(() => {
    const handleSync = (e) => {
      const next = e?.detail || document.documentElement.getAttribute("data-theme") || localStorage.getItem("creatorhub-theme") || "dark";
      if (next && next !== currentTheme) {
        setCurrentTheme(next);
      }
    };
    window.addEventListener("creatorhub-theme-change", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("creatorhub-theme-change", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [currentTheme]);

  const toggleTheme = () => {
    const next = currentTheme === "dark" ? "light" : "dark";
    setCurrentTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("creatorhub-theme", next);
    window.dispatchEvent(new CustomEvent("creatorhub-theme-change", { detail: next }));
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate("/", { replace: true });
  };

  const isCreator = user?.role?.toLowerCase() === "creator";
  const isAdmin = user?.role?.toLowerCase() === "admin";
  const profileUrl = isCreator ? "/creator/profile" : "/fan/profile";

  const userAvatar =
    user?.avatarUrl ||
    user?.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      user?.name || "U"
    )}&background=7c3aed&color=fff&size=100`;

  const username = `@${(user?.name || "user")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")}`;

  return (
    <aside className="sticky top-20 flex flex-col justify-between h-[calc(100vh-6rem)] w-64 xl:w-72 shrink-0 py-2 select-none">
      <div className="flex flex-col gap-4">
        {/* 1. User Profile Mini Card */}
        <Link
          to={profileUrl}
          className="group p-3.5 rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:border-purple-500/50 hover:shadow-lg transition-all flex items-center gap-3 no-underline text-inherit"
        >
          <div className="relative shrink-0">
            <img
              src={userAvatar}
              alt={user?.name || "User"}
              className="w-12 h-12 rounded-full object-cover ring-2 ring-purple-500/40 group-hover:scale-105 transition-transform"
              onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  user?.name || "U"
                )}&background=7c3aed&color=fff`;
              }}
            />
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)]" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm text-[var(--text-primary)] group-hover:text-purple-400 transition truncate">
                {user?.name || "Member"}
              </span>
              <span
                className="w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[9px] shrink-0"
                title="Verified User"
              >
                <FiCheck className="stroke-[3]" />
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] truncate">
              <span>{username}</span>
              <span>•</span>
              <span className="capitalize font-semibold text-purple-400">
                {isAdmin ? "Admin" : isCreator ? "Creator" : "Fan"}
              </span>
            </div>
          </div>
        </Link>

        {/* Wallet Balance Pill */}
        <div className="px-3.5 py-2 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <IoWalletOutline className="w-4 h-4 text-purple-400" />
            <span className="text-xs text-[var(--muted-text)] font-medium">Wallet Balance</span>
          </div>
          <span className="text-xs font-bold text-[var(--text-primary)]">
            {balance ?? 0} pts
          </span>
        </div>

        {/* 2. Primary Navigation Links */}
        <nav className="flex flex-col gap-1" aria-label="Main Navigation">
          {/* Home */}
          <button
            type="button"
            onClick={() => onNavClick && onNavClick("home")}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left ${
              activeNav === "home"
                ? "bg-purple-600/15 text-purple-300 border border-purple-500/30 shadow-xs"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
            }`}
          >
            <FiHome className={`w-5 h-5 ${activeNav === "home" ? "text-purple-400" : ""}`} />
            <span>Home</span>
          </button>

          {/* Explore */}
          <NavLink
            to="/fan/online"
            className={({ isActive }) =>
              `w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left no-underline ${
                isActive || activeNav === "explore"
                  ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
              }`
            }
          >
            <FiCompass className="w-5 h-5 text-indigo-400" />
            <span>Explore</span>
          </NavLink>

          {/* Messages */}
          <NavLink
            to="/messages"
            className={({ isActive }) =>
              `w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left no-underline ${
                isActive
                  ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
              }`
            }
          >
            <div className="flex items-center gap-3.5">
              <FiMessageSquare className="w-5 h-5 text-pink-400" />
              <span>Messages</span>
            </div>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-pink-500 text-white shadow-xs">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
          </NavLink>

          {/* Notifications */}
          <button
            type="button"
            onClick={() => onNavClick && onNavClick("notifications")}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left ${
              activeNav === "notifications"
                ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
            }`}
          >
            <div className="flex items-center gap-3.5">
              <FiBell className="w-5 h-5 text-amber-400" />
              <span>Notifications</span>
            </div>
            {notificationCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>

          {/* Bookmarks */}
          <button
            type="button"
            onClick={() => onNavClick && onNavClick("bookmarks")}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left ${
              activeNav === "bookmarks"
                ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
            }`}
          >
            <div className="flex items-center gap-3.5">
              <FiBookmark className="w-5 h-5 text-teal-400" />
              <span>Bookmarks</span>
            </div>
            {bookmarkCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--muted-text)]">
                {bookmarkCount}
              </span>
            )}
          </button>

          {/* My Profile */}
          <NavLink
            to={profileUrl}
            className={({ isActive }) =>
              `w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left no-underline ${
                isActive
                  ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
              }`
            }
          >
            <FiUser className="w-5 h-5 text-purple-400" />
            <span>My Profile</span>
          </NavLink>

          {/* Settings */}
          <NavLink
            to={profileUrl}
            className={({ isActive }) =>
              `w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-bold transition cursor-pointer text-left no-underline ${
                isActive
                  ? "bg-purple-600/15 text-purple-300 border border-purple-500/30"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
              }`
            }
          >
            <FiSettings className="w-5 h-5 text-slate-400" />
            <span>Settings</span>
          </NavLink>
        </nav>

        {/* 3. Primary Button: + Create Post */}
        <button
          type="button"
          onClick={onCreatePostClick}
          className="w-full mt-2 py-3.5 px-5 rounded-2xl text-sm font-extrabold text-white bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 shadow-lg shadow-purple-600/30 hover:shadow-purple-600/40 transition-all cursor-pointer flex items-center justify-center gap-2 group active:scale-[0.98]"
        >
          <FiPlus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300 stroke-[3]" />
          <span>Create Post</span>
        </button>
      </div>

      {/* 4. Bottom Controls: Theme + Logout */}
      <div className="pt-4 border-t border-[var(--border-main)]/60 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
        >
          {currentTheme === "dark" ? (
            <>
              <FiSun className="w-4 h-4 text-amber-400" />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <FiMoon className="w-4 h-4 text-indigo-400" />
              <span>Dark Mode</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400/90 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
        >
          <FiLogOut className="w-4 h-4" />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
}

export default HomeSidebar;
