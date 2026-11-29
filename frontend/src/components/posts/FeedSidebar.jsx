import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiUsers, FiTrendingUp, FiHeart, FiCheck } from "react-icons/fi";
import FollowButton from "../FollowButton";
import { creatorApi, postsApi } from "../../api/client";

function FeedSidebar({ onTagClick, onPostSelect }) {
  const token = useSelector((state) => state.auth.token);
  const currentUserId = useSelector((state) => state.auth.user?.id);

  const [suggestedCreators, setSuggestedCreators] = useState([]);
  const [trendingTags, setTrendingTags] = useState([]);
  const [popularPosts, setPopularPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadSidebarData = async () => {
      setLoading(true);
      try {
        const [creatorsRes, tagsRes, topPostsRes] = await Promise.allSettled([
          creatorApi.top({ limit: 6 }),
          token
            ? postsApi.tags(token, { limit: 8 })
            : Promise.resolve({ data: { data: { tags: [] } } }),
          postsApi.top({ limit: 4 }),
        ]);

        if (cancelled) return;

        if (
          creatorsRes.status === "fulfilled" &&
          creatorsRes.value.data?.data?.creators
        ) {
          const list = creatorsRes.value.data.data.creators.filter(
            (c) => c.userId !== currentUserId
          );
          setSuggestedCreators(list.slice(0, 4));
        }

        if (tagsRes.status === "fulfilled" && tagsRes.value.data?.data?.tags) {
          setTrendingTags(tagsRes.value.data.data.tags);
        }

        if (
          topPostsRes.status === "fulfilled" &&
          topPostsRes.value.data?.data?.posts
        ) {
          setPopularPosts(topPostsRes.value.data.data.posts.slice(0, 3));
        }
      } catch {
        // Fail gracefully
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadSidebarData();

    return () => {
      cancelled = true;
    };
  }, [token, currentUserId]);

  return (
    <aside className="space-y-5 select-none">
      {/* 1. Suggested Creators */}
      <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-gray-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <FiUsers className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              Suggested Creators
            </h3>
          </div>
          <Link
            to="/fan/online"
            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-700 transition no-underline"
          >
            See all
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3 animate-pulse">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-zinc-800 shrink-0" />
                  <div className="space-y-1.5">
                    <div className="w-24 h-3 bg-gray-100 dark:bg-zinc-800 rounded" />
                    <div className="w-16 h-2 bg-gray-100 dark:bg-zinc-800 rounded" />
                  </div>
                </div>
                <div className="w-16 h-7 rounded-xl bg-gray-100 dark:bg-zinc-800 shrink-0" />
              </div>
            ))}
          </div>
        ) : suggestedCreators.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400 py-2 text-center">
            No creators to suggest right now.
          </p>
        ) : (
          <div className="space-y-3.5">
            {suggestedCreators.map((creator) => {
              const name = creator.user?.name || creator.name || "Creator";
              const username = (creator.username || name)
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");

              let avatar =
                creator.profilePicture ||
                creator.avatarUrl ||
                creator.user?.avatarUrl;

              if (avatar && avatar.includes("name=Creator") && name) {
                avatar = avatar.replace(
                  "name=Creator",
                  `name=${encodeURIComponent(name)}`
                );
              }

              if (!avatar) {
                avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  name
                )}&background=7c3aed&color=fff&size=96`;
              }

              return (
                <div
                  key={creator.userId}
                  className="flex items-center justify-between gap-2.5"
                >
                  <Link
                    to={`/creators/${creator.userId}`}
                    className="flex items-center gap-2.5 min-w-0 no-underline group"
                  >
                    <img
                      src={avatar}
                      alt={name}
                      className="w-10 h-10 rounded-full object-cover border border-gray-100 dark:border-zinc-800 ring-1 ring-purple-500/10 shrink-0 group-hover:ring-purple-500/40 transition"
                      onError={(e) => {
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          name
                        )}&background=7c3aed&color=fff&size=96`;
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-xs text-gray-900 dark:text-white truncate group-hover:text-purple-600 transition">
                          {name}
                        </span>
                        <span
                          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-blue-500 text-white text-[8px] shrink-0"
                          title="Verified Creator"
                        >
                          <FiCheck className="w-2 h-2 stroke-[3]" />
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400 dark:text-gray-500 block truncate -mt-0.5">
                        @{username}
                      </span>
                    </div>
                  </Link>

                  <div className="shrink-0">
                    <FollowButton
                      creatorUserId={creator.userId}
                      initialFollowing={creator.following}
                      followerCount={creator.followerCount}
                      size="sm"
                      className="text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Trending Topics */}
      {trendingTags.length > 0 && (
        <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 mb-3 border-b border-gray-100 dark:border-zinc-800">
            <FiTrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              Trending Topics
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {trendingTags.map((t) => {
              const tagStr = typeof t === "string" ? t : t.tag || t.name;
              if (!tagStr) return null;
              return (
                <button
                  key={tagStr}
                  type="button"
                  onClick={() => onTagClick?.(tagStr)}
                  className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-gray-50 dark:bg-zinc-800 hover:bg-purple-50 dark:hover:bg-purple-950/30 text-gray-700 dark:text-zinc-300 hover:text-purple-600 dark:hover:text-purple-400 border border-gray-200 dark:border-zinc-700/60 hover:border-purple-300 transition cursor-pointer"
                >
                  #{tagStr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Popular Posts */}
      {popularPosts.length > 0 && (
        <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 mb-3 border-b border-gray-100 dark:border-zinc-800">
            <FiHeart className="w-4 h-4 text-rose-500" />
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              Popular Posts
            </h3>
          </div>

          <div className="space-y-2.5">
            {popularPosts.map((p) => {
              const authorName = p.creator?.name || p.authorName || "Creator";
              const snippet = p.caption || "Media post";
              return (
                <div
                  key={p.id}
                  onClick={() => onPostSelect?.(p)}
                  className="p-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800/60 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-100 dark:border-zinc-800 transition cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 block truncate">
                      {authorName}
                    </span>
                    <p className="text-xs text-gray-800 dark:text-gray-200 truncate group-hover:text-purple-600 transition">
                      {snippet}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold text-rose-500 shrink-0">
                    <FiHeart className="w-3.5 h-3.5 fill-rose-500" />
                    <span>{p.likeCount ?? p.likes ?? 0}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Mini Footer */}
      <div className="px-2 text-[11px] text-gray-400 dark:text-zinc-500 leading-relaxed flex flex-wrap gap-x-2 gap-y-1">
        <span>About</span>
        <span>•</span>
        <span>Help Center</span>
        <span>•</span>
        <span>Terms</span>
        <span>•</span>
        <span>Privacy</span>
        <span>•</span>
        <span>© 2026 Fappy</span>
      </div>
    </aside>
  );
}

export default FeedSidebar;
