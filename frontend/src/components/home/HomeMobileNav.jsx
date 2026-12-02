import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FiHome,
  FiCompass,
  FiPlus,
  FiMessageSquare,
  FiUser,
} from "react-icons/fi";

function HomeMobileNav({
  activeTab,
  onHomeClick,
  onCreateClick,
}) {
  const { user } = useSelector((state) => state.auth);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const totalUnread = useSelector((state) =>
    Object.values(state.dms.unreadByConversationId || {}).reduce(
      (sum, n) => sum + (n || 0),
      0
    )
  );

  if (activeCall) return null;

  const isCreator = user?.role?.toLowerCase() === "creator";
  const profileUrl = isCreator ? "/creator/profile" : "/fan/profile";

  const userAvatar =
    user?.avatarUrl ||
    user?.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      user?.name || "U"
    )}&background=7c3aed&color=fff&size=60`;

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--surface-main)]/95 backdrop-blur-xl border-t border-[var(--border-main)] py-2 px-3 shadow-2xl select-none"
      aria-label="Mobile Navigation"
    >
      <div className="max-w-md mx-auto flex items-center justify-between">
        {/* 1. Home */}
        <button
          type="button"
          onClick={onHomeClick}
          className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition cursor-pointer ${
            activeTab === "home"
              ? "text-purple-400 font-bold"
              : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
          }`}
        >
          <FiHome className="w-5 h-5" />
          <span className="text-[10px]">Home</span>
        </button>

        {/* 2. Explore */}
        <NavLink
          to="/fan/online"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition no-underline ${
              isActive
                ? "text-purple-400 font-bold"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
            }`
          }
        >
          <FiCompass className="w-5 h-5" />
          <span className="text-[10px]">Explore</span>
        </NavLink>

        {/* 3. Center Elevated Create Button */}
        <button
          type="button"
          onClick={onCreateClick}
          className="flex items-center justify-center -mt-5 w-12 h-12 rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 text-white shadow-lg shadow-purple-600/40 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          aria-label="Create Post"
        >
          <FiPlus className="w-6 h-6 stroke-[3]" />
        </button>

        {/* 4. Messages */}
        <NavLink
          to="/messages"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition no-underline ${
              isActive
                ? "text-purple-400 font-bold"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
            }`
          }
        >
          <div className="relative">
            <FiMessageSquare className="w-5 h-5" />
            {totalUnread > 0 && (
              <span className="absolute -top-1 -right-2 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-pink-500 text-white shadow-xs">
                {totalUnread > 9 ? "9+" : totalUnread}
              </span>
            )}
          </div>
          <span className="text-[10px]">Messages</span>
        </NavLink>

        {/* 5. Profile */}
        <NavLink
          to={profileUrl}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition no-underline ${
              isActive
                ? "text-purple-400 font-bold"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
            }`
          }
        >
          <img
            src={userAvatar}
            alt=""
            className="w-5 h-5 rounded-full object-cover ring-1 ring-purple-500/50"
            onError={(e) => {
              e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                user?.name || "U"
              )}&background=7c3aed&color=fff`;
            }}
          />
          <span className="text-[10px]">Profile</span>
        </NavLink>
      </div>
    </nav>
  );
}

export default HomeMobileNav;
