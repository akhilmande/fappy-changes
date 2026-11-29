import { useEffect } from "react";
import { Link } from "react-router-dom";
import { FiCheckCircle, FiPhone, FiStar, FiUsers, FiVideo, FiX } from "react-icons/fi";
import tickIcon from "../../assets/tick_icon.webp";

function CreatorQuickViewModal({ creator, isOpen, onClose, onFollowToggle, isFollowing }) {
  // Handle ESC key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !creator) return null;

  const avatar =
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;

  const username = creator.name
    ? `@${creator.name.toLowerCase().replace(/[^a-z0-9]/g, "")}`
    : "@creator";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-creator-title"
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl overflow-hidden p-6 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-[var(--muted-text)] hover:text-white hover:bg-[var(--surface-soft)] transition focus:outline-none focus:ring-2 focus:ring-purple-500"
          aria-label="Close modal"
        >
          <FiX className="w-5 h-5" />
        </button>

        {/* Header: Avatar, Name, Verified */}
        <div className="flex items-center gap-4 mb-5">
          <div className="relative">
            <img
              src={avatar}
              alt={creator.name}
              className="w-18 h-18 rounded-full object-cover border-2 border-purple-500 shadow-md bg-[var(--surface-soft)]"
              onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;
              }}
            />
            {creator.isOnline && (
              <span
                className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)] shadow-sm"
                title="Online now"
              />
            )}
          </div>

          <div className="min-w-0 grow">
            <div className="flex items-center gap-1.5">
              <h3 id="modal-creator-title" className="text-xl font-bold text-[var(--text-primary)] truncate">
                {creator.name}
              </h3>
              <img
                src={tickIcon}
                alt="Verified"
                className="w-4 h-4 shrink-0"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            </div>
            <span className="text-xs text-[var(--muted-text)] block truncate">
              {username} • {creator.country || "Global"}
            </span>

            <div className="flex items-center gap-1 text-xs font-semibold text-amber-400 mt-1">
              <FiStar className="fill-amber-400 w-3.5 h-3.5" />
              <span>4.9 / 5.0 (500+ orders)</span>
            </div>
          </div>
        </div>

        {/* Bio */}
        <div className="mb-6">
          <h4 className="text-xs uppercase tracking-wider font-bold text-[var(--muted-text)] mb-1.5">
            About Creator
          </h4>
          <p className="text-sm text-[var(--text-primary)] leading-relaxed bg-[var(--surface-soft)] p-3 rounded-xl border border-[var(--border-main)]">
            {creator.bio || "Welcome to my exclusive creator profile. Subscribe to access all my posts, video drops, and 1:1 calls."}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="p-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center gap-3">
            <FiUsers className="w-5 h-5 text-purple-400" />
            <div>
              <span className="text-sm font-bold text-[var(--text-primary)] block">
                {(creator.followerCount || 0).toLocaleString()}
              </span>
              <span className="text-[11px] text-[var(--muted-text)]">Followers</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center gap-3">
            <FiVideo className="w-5 h-5 text-pink-400" />
            <div>
              <span className="text-sm font-bold text-[var(--text-primary)] block">
                {creator.ratePerMinute ? `${creator.ratePerMinute} pts/min` : "Free"}
              </span>
              <span className="text-[11px] text-[var(--muted-text)]">1:1 Call Rate</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onFollowToggle && onFollowToggle(creator.userId)}
            className={`btn flex-1 py-3 text-sm font-semibold rounded-xl border transition ${
              isFollowing
                ? "bg-[var(--surface-soft)] text-purple-300 border-purple-500/50"
                : "secondary border-[var(--border-main)] hover:border-purple-400"
            }`}
          >
            {isFollowing ? "✓ Following" : "+ Follow"}
          </button>

          <Link
            to={creator.userId ? `/creators/${creator.userId}` : "/signup"}
            onClick={onClose}
            className="btn primary flex-1 py-3 text-sm font-semibold rounded-xl text-center shadow-lg shadow-purple-500/20 hover:opacity-95 transition"
          >
            View Full Profile
          </Link>
        </div>
      </div>
    </div>
  );
}

export default CreatorQuickViewModal;
