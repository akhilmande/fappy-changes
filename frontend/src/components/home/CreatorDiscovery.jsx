import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiEye, FiSearch, FiStar, FiUsers, FiVideo, FiCheck, FiHeart } from "react-icons/fi";
import { toastShown } from "../../features/ui/toastSlice";
import tickIcon from "../../assets/tick_icon.webp";
import CreatorQuickViewModal from "./CreatorQuickViewModal";

// Reusable Skeleton Card for loading states
export function CreatorCardSkeleton() {
  return (
    <div className="card rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] p-5 animate-pulse">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="w-16 h-16 rounded-full bg-[var(--surface-soft)]" />
        <div className="w-12 h-6 rounded-md bg-[var(--surface-soft)]" />
      </div>
      <div className="h-5 w-3/4 rounded bg-[var(--surface-soft)] mb-2" />
      <div className="h-3 w-1/2 rounded bg-[var(--surface-soft)] mb-4" />
      <div className="h-8 w-full rounded bg-[var(--surface-soft)] mb-4" />
      <div className="pt-3 border-t border-[var(--border-main)] flex justify-between items-center">
        <div className="h-4 w-16 rounded bg-[var(--surface-soft)]" />
        <div className="h-8 w-20 rounded-lg bg-[var(--surface-soft)]" />
      </div>
    </div>
  );
}

// Interactive Discovery Card
export function DiscoveryCreatorCard({ creator, onQuickView, isFollowed, onToggleFollow }) {
  const { token } = useSelector((state) => state.auth);

  const avatar =
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;

  const username = creator.name
    ? `@${creator.name.toLowerCase().replace(/[^a-z0-9]/g, "")}`
    : "@creator";

  return (
    <div className="group card relative flex flex-col justify-between p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:border-purple-500/50 hover:shadow-[0_8px_30px_rgba(141,91,255,0.12)] transition-all duration-300">
      <div>
        {/* Top: Avatar, Online Status & Rating */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="relative">
            <img
              src={avatar}
              alt={creator.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-purple-500/40 bg-[var(--surface-soft)] group-hover:scale-105 transition-transform duration-300"
              onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(creator.name || "C")}&background=8d5bff&color=fff`;
              }}
            />
            {creator.isOnline && (
              <span
                className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)] shadow-sm"
                title="Online now"
              />
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-soft)] border border-[var(--border-main)]">
              <FiStar className="text-amber-400 fill-amber-400 w-3 h-3" />
              <span>4.9</span>
            </div>
            {creator.ratePerMinute != null && (
              <span className="text-[11px] text-[var(--muted-text)] font-medium">
                {creator.ratePerMinute} pts/min
              </span>
            )}
          </div>
        </div>

        {/* Creator Info */}
        <div className="mb-2">
          <div className="flex items-center gap-1">
            <h4 className="font-bold text-base text-[var(--text-primary)] group-hover:text-purple-300 transition-colors truncate">
              {creator.name || "Creator"}
            </h4>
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
            {username}
          </span>
        </div>

        {/* Short Bio */}
        <p className="text-xs text-[var(--muted-text)] line-clamp-2 leading-relaxed mb-4">
          {creator.bio || "Follow my profile for daily updates, exclusive photo sets, and 1:1 calls."}
        </p>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)]">
          <FiUsers className="w-3.5 h-3.5 text-purple-400" />
          <span className="font-semibold text-[var(--text-primary)]">
            {(creator.followerCount || 0).toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick View Modal Trigger */}
          <button
            type="button"
            onClick={() => onQuickView(creator)}
            className="p-2 rounded-lg border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-nav)] text-[var(--muted-text)] hover:text-white transition"
            title="Quick preview"
            aria-label={`Preview ${creator.name}`}
          >
            <FiEye className="w-4 h-4" />
          </button>

          {/* Subscribe or Profile Link */}
          <Link
            to={token && creator.userId ? `/creators/${creator.userId}` : "/signup"}
            className="btn primary text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm hover:opacity-95 active:scale-95 transition"
          >
            {token ? "Profile" : "Subscribe"}
          </Link>
        </div>
      </div>
    </div>
  );
}

// Fallback creators if the database is newly initialized
const FALLBACK_DISCOVERY = [
  {
    userId: "disc-1",
    name: "Sophia Chen",
    bio: "Concept artist & UI designer. Behind-the-scenes streams, 3D asset downloads, and design tutorials.",
    country: "Singapore",
    followerCount: 14200,
    ratePerMinute: "45",
    isOnline: true,
    category: "art",
  },
  {
    userId: "disc-2",
    name: "Alex Rivera",
    bio: "Pro gamer & esports coach. Live commentary, tactical masterclasses, and subscriber team matches.",
    country: "Canada",
    followerCount: 22800,
    ratePerMinute: "60",
    isOnline: true,
    category: "gaming",
  },
  {
    userId: "disc-3",
    name: "Chloe Martin",
    bio: "Yoga instructor & mindfulness guide. Daily morning sessions, breathing guides, and wellness tips.",
    country: "Australia",
    followerCount: 19500,
    ratePerMinute: "40",
    isOnline: false,
    category: "fitness",
  },
  {
    userId: "disc-4",
    name: "Liam O'Connor",
    bio: "Acoustic guitarist and songwriter. Exclusive song releases, tab sheets, and live request sessions.",
    country: "Ireland",
    followerCount: 9800,
    ratePerMinute: "35",
    isOnline: true,
    category: "music",
  },
  {
    userId: "disc-5",
    name: "Zara Patel",
    bio: "Fashion creator and style consultant. Weekly lookbooks, thrift flips, and personal style calls.",
    country: "India",
    followerCount: 31200,
    ratePerMinute: "55",
    isOnline: false,
    category: "popular",
  },
  {
    userId: "disc-6",
    name: "Dante Silva",
    bio: "Chef & culinary content creator. Gourmet recipes, technique breakdowns, and live cook-alongs.",
    country: "Brazil",
    followerCount: 16700,
    ratePerMinute: "50",
    isOnline: true,
    category: "trending",
  },
];

function CreatorDiscovery({ creators = [], activeCategory = "all", loading = false }) {
  const dispatch = useDispatch();
  const [searchTerm, setSearchTerm] = useState("");
  const [quickViewCreator, setQuickViewCreator] = useState(null);
  const [followedIds, setFollowedIds] = useState(new Set());

  // Handle follow toggle with optimistic state and toast alert
  const handleToggleFollow = (creatorId) => {
    setFollowedIds((prev) => {
      const next = new Set(prev);
      const isNowFollowed = !next.has(creatorId);
      if (isNowFollowed) {
        next.add(creatorId);
        dispatch(toastShown({ type: "success", message: "Creator followed!" }));
      } else {
        next.delete(creatorId);
        dispatch(toastShown({ type: "info", message: "Creator unfollowed" }));
      }
      return next;
    });
  };

  // Merge real creators with fallbacks if database has fewer creators
  const combinedList = useMemo(() => {
    if (creators && creators.length >= 3) {
      return creators;
    }
    return [...creators, ...FALLBACK_DISCOVERY.slice(creators.length)];
  }, [creators]);

  // Client-side filtering by category & search input
  const filteredCreators = useMemo(() => {
    return combinedList.filter((c) => {
      const name = (c.name || "").toLowerCase();
      const bio = (c.bio || "").toLowerCase();
      const query = searchTerm.trim().toLowerCase();

      const matchesSearch = !query || name.includes(query) || bio.includes(query);

      // Category filter simulation
      let matchesCategory = true;
      if (activeCategory === "trending" || activeCategory === "popular") {
        matchesCategory = (c.followerCount || 0) > 10000 || c.category === activeCategory;
      } else if (activeCategory === "video") {
        matchesCategory = c.ratePerMinute != null;
      } else if (activeCategory === "live") {
        matchesCategory = c.isOnline === true;
      } else if (activeCategory !== "all") {
        matchesCategory = c.category === activeCategory || bio.includes(activeCategory);
      }

      return matchesSearch && matchesCategory;
    });
  }, [combinedList, searchTerm, activeCategory]);

  return (
    <section id="discover" className="py-10">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse" />
            <span className="text-xs font-bold tracking-wider uppercase text-purple-400">
              Community
            </span>
          </div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Discover Creators
            </h2>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--muted-text)]">
              {filteredCreators.length} Available
            </span>
          </div>
          <p className="text-sm text-[var(--muted-text)] mt-1">
            Explore verified talent, preview exclusive offerings, and subscribe to your favorites.
          </p>
        </div>

        {/* Live Search Bar */}
        <div className="relative w-full md:w-80">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted-text)] w-4 h-4 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, skill, bio..."
            className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--input-text)] focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500 transition shadow-sm"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted-text)] hover:text-white"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Grid of Creators / Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <CreatorCardSkeleton key={i} />
          ))}
        </div>
      ) : filteredCreators.length === 0 ? (
        <div className="card text-center py-12 px-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)]">
          <p className="text-base font-semibold text-[var(--text-primary)] mb-1">
            No creators found
          </p>
          <p className="text-xs text-[var(--muted-text)] mb-4">
            Try adjusting your search term or select another category filter.
          </p>
          <button
            type="button"
            onClick={() => setSearchTerm("")}
            className="btn secondary text-xs font-semibold px-4 py-2 rounded-lg"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredCreators.map((creator) => (
            <DiscoveryCreatorCard
              key={creator.userId || creator.name}
              creator={creator}
              onQuickView={(c) => setQuickViewCreator(c)}
              isFollowed={followedIds.has(creator.userId)}
              onToggleFollow={handleToggleFollow}
            />
          ))}
        </div>
      )}

      {/* Quick View Modal */}
      <CreatorQuickViewModal
        creator={quickViewCreator}
        isOpen={!!quickViewCreator}
        onClose={() => setQuickViewCreator(null)}
        isFollowing={quickViewCreator ? followedIds.has(quickViewCreator.userId) : false}
        onFollowToggle={handleToggleFollow}
      />
    </section>
  );
}

export default CreatorDiscovery;
