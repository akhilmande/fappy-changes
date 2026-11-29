import { useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiCheckCircle, FiEye, FiHeart, FiRadio, FiStar, FiUsers, FiVideo } from "react-icons/fi";
import { toastShown } from "../../features/ui/toastSlice";
import tickIcon from "../../assets/tick_icon.webp";
import CreatorQuickViewModal from "./CreatorQuickViewModal";

const DEFAULT_FEATURED = [
  {
    userId: "feat-1",
    name: "Aria Thorne",
    bio: "Digital artist, cosplayer & weekly live painting streams. Full gallery access for subscribers!",
    country: "United States",
    followerCount: 24500,
    ratePerMinute: "60",
    profilePicture: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80",
    coverImage: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
    isOnline: true,
    category: "Art & Cosplay",
  },
  {
    userId: "feat-2",
    name: "Marcus Cole",
    bio: "Certified fitness trainer & nutritionist. Daily workout drops, customized meal plans & 1:1 video coaching.",
    country: "United Kingdom",
    followerCount: 18200,
    ratePerMinute: "75",
    profilePicture: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80",
    coverImage: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=800&q=80",
    isOnline: true,
    category: "Fitness & Health",
  },
  {
    userId: "feat-3",
    name: "Kira Vance",
    bio: "Electronic music producer & DJ. Exclusive tracks, stem downloads, and VIP livestream sets every weekend.",
    country: "Germany",
    followerCount: 31000,
    ratePerMinute: "50",
    profilePicture: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80",
    coverImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80",
    isOnline: false,
    category: "Music & Live",
  },
];

function FeaturedCreators({ creators = [] }) {
  const dispatch = useDispatch();
  const { token } = useSelector((state) => state.auth);
  const [favorites, setFavorites] = useState(new Set());
  const [selectedCreator, setSelectedCreator] = useState(null);

  const handleFavoriteToggle = (id, name, e) => {
    e.preventDefault();
    e.stopPropagation();

    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        dispatch(toastShown({ type: "info", message: `Removed ${name} from favorites` }));
      } else {
        next.add(id);
        dispatch(toastShown({ type: "success", message: `Added ${name} to favorites!` }));
      }
      return next;
    });
  };

  // Combine real database creators with high-quality fallbacks
  const displayCreators = creators.length >= 3 
    ? creators.slice(0, 3).map((c, i) => ({
        ...c,
        coverImage: DEFAULT_FEATURED[i]?.coverImage || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
        category: DEFAULT_FEATURED[i]?.category || "Featured Creator",
      }))
    : DEFAULT_FEATURED;

  return (
    <section className="py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-pulse" />
            <span className="text-xs font-bold tracking-wider uppercase text-pink-400">
              Spotlight
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Featured Creators
          </h2>
          <p className="text-sm text-[var(--muted-text)] mt-1">
            Top-ranked creators delivering world-class exclusive media and live experiences.
          </p>
        </div>

        <a
          href="#discover"
          className="text-sm font-semibold text-purple-400 hover:text-purple-300 flex items-center gap-1 shrink-0 self-start sm:self-auto transition"
        >
          <span>View all creators</span>
          <span>&rarr;</span>
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayCreators.map((creator) => {
          const avatar =
            creator.profilePicture ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;

          const isFav = favorites.has(creator.userId);

          return (
            <div
              key={creator.userId || creator.name}
              className="group card relative overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:border-purple-500/60 hover:shadow-[0_12px_36px_rgba(141,91,255,0.18)] transition-all duration-300 flex flex-col p-0 cursor-pointer"
              onClick={() => setSelectedCreator(creator)}
            >
              {/* Cover Banner */}
              <div className="relative h-36 w-full overflow-hidden bg-gradient-to-r from-purple-900/40 to-pink-900/40">
                <img
                  src={creator.coverImage}
                  alt=""
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => {
                    e.target.style.display = "none";
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-main)] via-transparent to-black/30" />

                {/* Category Chip */}
                <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md text-[11px] font-semibold text-white px-2.5 py-1 rounded-full border border-white/10">
                  {creator.category}
                </div>

                {creator.isOnline && (
                  <div className="absolute top-3 left-3 bg-emerald-500/90 text-white text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>ONLINE</span>
                  </div>
                )}

                {/* Interactive Favorite Button */}
                <button
                  type="button"
                  onClick={(e) => handleFavoriteToggle(creator.userId, creator.name, e)}
                  className={`absolute bottom-3 right-3 p-2 rounded-full backdrop-blur-md border transition active:scale-90 ${
                    isFav
                      ? "bg-red-500/90 text-white border-red-500 shadow-md"
                      : "bg-black/50 text-white/80 border-white/20 hover:text-red-400 hover:bg-black/70"
                  }`}
                  aria-label={isFav ? "Unfavorite" : "Favorite"}
                >
                  <FiHeart className={`w-4 h-4 ${isFav ? "fill-white" : ""}`} />
                </button>
              </div>

              {/* Creator Card Content */}
              <div className="p-5 pt-0 flex flex-col grow relative">
                {/* Floating Avatar */}
                <div className="relative -mt-10 mb-3 flex items-end justify-between">
                  <div className="relative">
                    <img
                      src={avatar}
                      alt={creator.name}
                      className="w-20 h-20 rounded-full object-cover border-4 border-[var(--surface-main)] shadow-lg bg-[var(--surface-soft)] group-hover:border-purple-500/40 transition-colors"
                      onError={(e) => {
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;
                      }}
                    />
                    <img
                      src={tickIcon}
                      alt="Verified"
                      className="w-5 h-5 absolute bottom-0 right-0 rounded-full shadow-sm"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-1 text-xs font-semibold bg-[var(--surface-soft)] border border-[var(--border-main)] px-2.5 py-1 rounded-full text-amber-400">
                    <FiStar className="fill-amber-400 w-3.5 h-3.5" />
                    <span className="text-[var(--text-primary)]">4.9</span>
                  </div>
                </div>

                {/* Name & Handle */}
                <div className="mb-2">
                  <h3 className="font-bold text-lg text-[var(--text-primary)] group-hover:text-purple-300 transition-colors truncate">
                    {creator.name}
                  </h3>
                  <span className="text-xs text-[var(--muted-text)] block truncate">
                    @{creator.name?.toLowerCase().replace(/\s+/g, "") || "creator"} • {creator.country || "Global"}
                  </span>
                </div>

                {/* Bio */}
                <p className="text-xs sm:text-sm text-[var(--muted-text)] line-clamp-2 leading-relaxed mb-4">
                  {creator.bio || "Welcome to my exclusive creator profile. Subscribe to access all my posts, videos, and private calls."}
                </p>

                {/* Meta stats bar */}
                <div className="grid grid-cols-2 gap-2 py-3 px-3 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] text-xs mb-4 mt-auto">
                  <div className="flex items-center gap-2">
                    <FiUsers className="w-4 h-4 text-purple-400" />
                    <div>
                      <span className="font-bold text-[var(--text-primary)] block">
                        {(creator.followerCount || 0).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-[var(--muted-text)]">Followers</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-l border-[var(--border-main)] pl-3">
                    <FiVideo className="w-4 h-4 text-pink-400" />
                    <div>
                      <span className="font-bold text-[var(--text-primary)] block">
                        {creator.ratePerMinute ? `${creator.ratePerMinute} pts` : "Free"}
                      </span>
                      <span className="text-[10px] text-[var(--muted-text)]">Call rate/min</span>
                    </div>
                  </div>
                </div>

                {/* CTA Action */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCreator(creator);
                    }}
                    className="btn secondary py-2.5 px-3 rounded-xl text-xs font-semibold border border-[var(--border-main)] hover:border-purple-400 transition"
                    title="Quick preview"
                  >
                    <FiEye className="w-4 h-4" />
                  </button>

                  <Link
                    to={token && creator.userId ? `/creators/${creator.userId}` : "/signup"}
                    onClick={(e) => e.stopPropagation()}
                    className="btn primary grow text-center text-xs sm:text-sm font-semibold py-2.5 rounded-xl shadow-md shadow-purple-500/15 group-hover:opacity-95 active:scale-95 transition"
                  >
                    {token ? "View Profile" : "Subscribe to Creator"}
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick View Modal */}
      <CreatorQuickViewModal
        creator={selectedCreator}
        isOpen={!!selectedCreator}
        onClose={() => setSelectedCreator(null)}
      />
    </section>
  );
}

export default FeaturedCreators;
