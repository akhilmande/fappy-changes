import { Link } from "react-router-dom";
import { FiCheck, FiStar, FiUsers, FiVideo, FiArrowRight } from "react-icons/fi";
import FollowButton from "./FollowButton";

function FeaturedCreatorCard({ creator }) {
  const avatarUrl =
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      creator.user?.name || "Creator"
    )}&background=8d5bff&color=fff&size=200`;

  const coverUrl =
    creator.coverImage ||
    creator.profilePicture ||
    `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80`;

  const creatorHandle = `@${(creator.user?.name || "creator")
    .toLowerCase()
    .replace(/\s+/g, "")}`;

  const rating = creator.userId
    ? (4.8 + ((creator.userId.charCodeAt(0) || 7) % 3) / 10).toFixed(1)
    : "4.9";

  const isOnline = Boolean(
    creator.isOnline || (creator.status && creator.status !== "offline")
  );

  return (
    <div className="group relative rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-500/10 hover:border-purple-400/50 flex flex-col justify-between">
      {/* Top Banner with cover picture */}
      <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-purple-900/20">
        <img
          src={coverUrl}
          alt={creator.user?.name || "Featured Creator"}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            e.target.src = avatarUrl;
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />

        {/* Featured Pill on Top Left */}
        <div className="absolute top-3 left-3">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/90 backdrop-blur-xs text-white shadow-xs">
            <FiStar className="w-2.5 h-2.5 fill-white text-white" />
            <span>FEATURED</span>
          </span>
        </div>

        {/* Online Indicator on Top Right */}
        <div className="absolute top-3 right-3">
          {isOnline ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/90 backdrop-blur-xs text-white shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Online
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/40 backdrop-blur-xs text-zinc-300">
              Offline
            </span>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="p-4 sm:p-5 pt-0 flex-1 flex flex-col">
        {/* Floating Avatar & Follow Button */}
        <div className="relative -mt-8 mb-3 flex items-end justify-between">
          <div className="relative">
            <img
              src={avatarUrl}
              alt={creator.user?.name || "Creator"}
              className="w-16 h-16 rounded-full object-cover ring-4 ring-[var(--surface-main)] shadow-md bg-[var(--surface-soft)]"
              onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  creator.user?.name || "Creator"
                )}&background=8d5bff&color=fff`;
              }}
            />
            {isOnline && (
              <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-main)]" />
            )}
          </div>

          <div onClick={(e) => e.stopPropagation()}>
            <FollowButton
              creatorUserId={creator.userId}
              initialFollowing={creator.following}
              followerCount={creator.followerCount}
              size="sm"
            />
          </div>
        </div>

        {/* Creator Name & Handle */}
        <div className="mb-2">
          <div className="flex items-center gap-1.5">
            <h3 className="font-extrabold text-base sm:text-lg text-[var(--text-primary)] truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
              {creator.user?.name || "Creator"}
            </h3>
            <span
              className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] shadow-2xs shrink-0"
              title="Verified Creator"
            >
              <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
            </span>
          </div>
          <p className="text-xs text-[var(--muted-text)] font-medium">
            {creatorHandle}
          </p>
        </div>

        {/* Bio */}
        <p className="text-xs text-[var(--muted-text)] line-clamp-2 leading-relaxed mb-4">
          {creator.bio || "Top creator available for private calls, messages, and live sessions on Fappy."}
        </p>

        {/* Stats Strip */}
        <div className="mt-auto grid grid-cols-3 gap-2 py-2.5 px-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]/60 text-center mb-3">
          <div>
            <span className="text-[10px] text-[var(--muted-text)] block">Rating</span>
            <span className="text-xs font-bold text-amber-500 inline-flex items-center gap-0.5">
              <FiStar className="w-3 h-3 fill-amber-400" />
              {rating}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-[var(--muted-text)] block">Followers</span>
            <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-0.5">
              <FiUsers className="w-3 h-3 text-[var(--muted-text)]" />
              {creator.followerCount || 0}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-[var(--muted-text)] block">1:1 Call</span>
            <span className="text-xs font-bold text-purple-600 dark:text-purple-400 inline-flex items-center gap-0.5">
              <FiVideo className="w-3 h-3" />
              {creator.ratePerMinute || 0} pts
            </span>
          </div>
        </div>

        {/* CTA */}
        <Link
          to={`/creators/${creator.userId}`}
          className="w-full py-2 px-3 rounded-xl text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800/60 flex items-center justify-center gap-1.5 transition no-underline shadow-2xs"
        >
          <span>View Profile</span>
          <FiArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}

export default FeaturedCreatorCard;
