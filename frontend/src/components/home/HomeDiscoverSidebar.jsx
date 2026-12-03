import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FiSearch,
  FiX,
  FiTrendingUp,
  FiCheck,
  FiHeart,
  FiUsers,
  FiArrowRight,
  FiCompass,
} from "react-icons/fi";
import FollowButton from "../FollowButton";
import { postsApi, creatorApi } from "../../api/client";

const DEFAULT_COVERS = [
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
];

function HomeDiscoverSidebar({
  searchQuery = "",
  onlineStatusById,
  onSearchChange,
  onTagClick,
  onPostSelect,
}) {
  const { token, user } = useSelector((state) => state.auth);

  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [suggestedCreators, setSuggestedCreators] = useState([]);
  const [trendingTags, setTrendingTags] = useState([]);
  const [popularPosts, setPopularPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sync prop changes to local input
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  // Debounce search input (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== searchQuery) {
        onSearchChange(localSearch);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [localSearch, searchQuery, onSearchChange]);

  // Load Suggested Creators, Trending Tags, and Top Posts via existing APIs
  useEffect(() => {
    let cancelled = false;

    const loadDiscoveryData = async () => {
      setLoading(true);
      try {
        const [creatorsRes, tagsRes, topPostsRes] = await Promise.allSettled([
          creatorApi.top({ limit: 4 }),
          token ? postsApi.tags(token, { limit: 8 }) : Promise.resolve({ data: { data: { tags: [] } } }),
          postsApi.top({ limit: 3 }),
        ]);

        if (cancelled) return;

        if (creatorsRes.status === "fulfilled" && creatorsRes.value.data?.data?.creators) {
          // Filter out current user
          const creators = creatorsRes.value.data.data.creators.filter(
            (c) => c.userId !== user?.id
          );
          setSuggestedCreators(creators.slice(0, 3));
        }

        if (tagsRes.status === "fulfilled" && tagsRes.value.data?.data?.tags) {
          setTrendingTags(tagsRes.value.data.data.tags);
        }

        if (topPostsRes.status === "fulfilled" && topPostsRes.value.data?.data?.posts) {
          setPopularPosts(topPostsRes.value.data.data.posts.slice(0, 3));
        }
      } catch (err) {
        console.error("Discovery sidebar load error", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDiscoveryData();

    return () => {
      cancelled = true;
    };
  }, [token, user?.id]);

  return (
    <aside className="sticky top-20 flex flex-col gap-5 w-72 xl:w-80 shrink-0 py-2 select-none">
      {/* 1. Search Bar with Debounce */}
      <div className="relative">
        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)] pointer-events-none" />
        <input
          type="text"
          placeholder="Search posts, creators, tags..."
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
          className="w-full pl-10 pr-9 py-2.5 rounded-2xl text-xs sm:text-sm border border-[var(--border-input)] bg-[var(--surface-main)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 shadow-xs transition"
        />
        {localSearch && (
          <button
            type="button"
            onClick={() => {
              setLocalSearch("");
              onSearchChange("");
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)] hover:text-[var(--text-primary)] p-0.5"
          >
            <FiX className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 2. Suggested Creators Card */}
      <div className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 shadow-sm flex flex-col gap-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]/60">
          <div className="flex items-center gap-2">
            <FiUsers className="w-4 h-4 text-purple-400" />
            <h3 className="font-bold text-sm text-[var(--text-primary)]">
              Suggested Creators
            </h3>
          </div>
          <Link
            to="/fan/online"
            className="text-[11px] font-bold text-purple-400 hover:text-purple-300 transition"
          >
            See all
          </Link>
        </div>

        {suggestedCreators.length === 0 ? (
          <p className="text-xs text-[var(--muted-text)] py-2 text-center">
            {loading ? "Finding creators..." : "No new creators to suggest."}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {suggestedCreators.map((creator, idx) => {
              const fallbackCover =
                DEFAULT_COVERS[idx % DEFAULT_COVERS.length];
              const coverImg =
                creator.coverImage ||
                creator.bannerUrl ||
                creator.cover ||
                creator.banner ||
                fallbackCover;

              let avatar =
                creator.profilePicture ||
                creator.avatarUrl ||
                creator.avatar ||
                creator.user?.avatarUrl;

              // If the profilePicture is the generic "name=Creator" UI-avatars placeholder,
              // adapt it so that the creator's real name is used.
              if (avatar && avatar.includes("name=Creator") && creator.name) {
                avatar = avatar.replace(
                  "name=Creator",
                  `name=${encodeURIComponent(creator.name)}`
                );
              }

              if (!avatar) {
                avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  creator.name || "C"
                )}&background=7c3aed&color=fff&size=128`;
              }

              const handle = `@${(creator.name || "creator")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "")}`;

              return (
                <div
                  key={creator.userId}
                  className="group relative rounded-2xl border border-[var(--border-main)]/80 bg-[var(--surface-soft)] p-3 hover:border-purple-500/40 transition flex flex-col gap-2.5 overflow-hidden"
                >
                  {/* Top Cover / Banner Image */}
                  <div className="relative h-14 -mx-3 -mt-3 overflow-hidden bg-gradient-to-r from-purple-900/40 via-indigo-900/30 to-purple-800/40 border-b border-[var(--border-main)]/40">
                    <img
                      src={coverImg}
                      alt={`${creator.name || "Creator"} cover`}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        e.target.src = fallbackCover;
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-soft)]/60 via-transparent to-black/20 pointer-events-none" />
                    {(() => {
                      const liveStatus = onlineStatusById
                        ? onlineStatusById[creator.userId]
                        : creator.status || (creator.isOnline ? "online" : "offline");
                      if (liveStatus === "streaming") {
                        return (
                          <span className="absolute top-2 right-2.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-red-600/90 text-white border border-red-400/40 backdrop-blur-xs z-10">
                            LIVE
                          </span>
                        );
                      }
                      if (liveStatus && liveStatus !== "offline") {
                        return (
                          <span className="absolute top-2 right-2.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 backdrop-blur-xs z-10">
                            Online
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  {/* Creator Info & Avatar */}
                  <div className="flex items-start justify-between gap-2 -mt-7">
                    <Link
                      to={`/creators/${creator.userId}`}
                      className="relative block shrink-0 z-10"
                    >
                      <img
                        src={avatar}
                        alt={creator.name || "Creator"}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-[var(--surface-soft)] shadow-sm bg-[var(--surface-main)]"
                        onError={(e) => {
                          e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            creator.name || "C"
                          )}&background=7c3aed&color=fff&size=128`;
                        }}
                      />
                    </Link>

                    {/* Follow Button */}
                    <div className="pt-4">
                      <FollowButton
                        creatorUserId={creator.userId}
                        size="sm"
                        className="text-xs"
                      />
                    </div>
                  </div>

                  {/* Name and Handle */}
                  <div className="min-w-0">
                    <Link
                      to={`/creators/${creator.userId}`}
                      className="flex items-center gap-1 font-bold text-xs text-[var(--text-primary)] hover:text-purple-400 transition truncate"
                    >
                      <span className="truncate">{creator.name}</span>
                      <span
                        className="w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[8px] shrink-0"
                        title="Verified"
                      >
                        <FiCheck className="stroke-[3]" />
                      </span>
                    </Link>
                    <span className="text-[11px] text-[var(--muted-text)] block truncate">
                      {handle}
                    </span>
                  </div>

                  {/* Bio snippet */}
                  {creator.bio && (
                    <p className="text-[11px] text-[var(--muted-text)] line-clamp-2 leading-relaxed">
                      {creator.bio}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Trending Tags */}
      {trendingTags.length > 0 && (
        <div className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]/60">
            <div className="flex items-center gap-2">
              <FiTrendingUp className="w-4 h-4 text-pink-400" />
              <h3 className="font-bold text-sm text-[var(--text-primary)]">
                Trending Topics
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {trendingTags.map((t) => {
              const tagStr = typeof t === "string" ? t : t.tag || t.name;
              if (!tagStr) return null;
              return (
                <button
                  key={tagStr}
                  type="button"
                  onClick={() => onTagClick && onTagClick(tagStr)}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--text-primary)] hover:border-purple-500/50 hover:text-purple-300 transition cursor-pointer"
                >
                  #{tagStr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Popular Posts Spotlight */}
      {popularPosts.length > 0 && (
        <div className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]/60">
            <div className="flex items-center gap-2">
              <FiHeart className="w-4 h-4 text-rose-400" />
              <h3 className="font-bold text-sm text-[var(--text-primary)]">
                Popular Posts
              </h3>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {popularPosts.map((p) => {
              const pAuthor = p.creator?.name || p.authorName || "Creator";
              const snippet = p.caption || "Media post";

              return (
                <div
                  key={p.id}
                  onClick={() => onPostSelect && onPostSelect(p)}
                  className="p-2.5 rounded-2xl bg-[var(--surface-soft)] hover:bg-[var(--surface-input)] border border-[var(--border-main)]/70 transition cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold text-purple-400 block truncate">
                      {pAuthor}
                    </span>
                    <p className="text-xs text-[var(--text-primary)] truncate group-hover:text-purple-300 transition">
                      {snippet}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 text-xs font-bold text-rose-400 shrink-0">
                    <FiHeart className="w-3.5 h-3.5 fill-rose-400" />
                    <span>{p.likeCount ?? p.likes ?? 0}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Platform Footer Info */}
      <div className="px-2 text-[11px] text-[var(--muted-text)] leading-relaxed flex flex-wrap gap-x-2 gap-y-1">
        <span>About</span>
        <span>•</span>
        <span>Help Center</span>
        <span>•</span>
        <span>Terms</span>
        <span>•</span>
        <span>Privacy</span>
        <span>•</span>
        <span>© 2026 Fappy Platform</span>
      </div>
    </aside>
  );
}

export default HomeDiscoverSidebar;
