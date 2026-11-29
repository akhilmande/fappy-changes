import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { FiSearch, FiX, FiTag } from "react-icons/fi";
import { postsApi } from "../../api/client";

const TYPES = [
  { key: "ALL", label: "All" },
  { key: "IMAGE", label: "Photos" },
  { key: "VIDEO", label: "Videos" },
  { key: "TEXT", label: "Text" },
];

function PostFilters({ filters, onChange, resultCount }) {
  const token = useSelector((state) => state.auth.token);
  const [text, setText] = useState(filters.q || "");
  const [popularTags, setPopularTags] = useState([]);

  // Debounce free-text search (300ms)
  useEffect(() => {
    if (text === (filters.q || "")) return undefined;
    const id = setTimeout(() => onChange({ q: text }), 300);
    return () => clearTimeout(id);
  }, [text, filters.q, onChange]);

  // Keep local text input in sync if parent resets filters
  useEffect(() => {
    setText(filters.q || "");
  }, [filters.q]);

  // Fetch popular tag suggestions
  useEffect(() => {
    let cancelled = false;
    if (!token) return undefined;
    postsApi
      .tags(token, { limit: 12 })
      .then(({ data }) => {
        if (!cancelled) setPopularTags(data.data.tags || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  const toggleTag = (tag) => {
    const active = filters.tags || [];
    onChange({
      tags: active.includes(tag)
        ? active.filter((t) => t !== tag)
        : [...active, tag],
    });
  };

  const removeTag = (tag) => {
    const active = filters.tags || [];
    onChange({ tags: active.filter((t) => t !== tag) });
  };

  const clearAll = () => {
    setText("");
    onChange({ q: "", tags: [], type: "ALL" });
  };

  const hasFilters =
    !!filters.q || (filters.tags || []).length > 0 || filters.type !== "ALL";

  return (
    <div className="rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-4 mb-6 shadow-xs flex flex-col gap-3">
      {/* 1. Search Bar */}
      <div className="relative flex items-center">
        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-zinc-500 pointer-events-none" />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search creators, captions or tags..."
          aria-label="Search posts"
          className="w-full pl-10 pr-9 py-2.5 rounded-xl text-xs sm:text-sm bg-gray-50 dark:bg-zinc-800/80 border border-gray-200 dark:border-zinc-700/80 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600 transition"
        />
        {text && (
          <button
            type="button"
            onClick={() => {
              setText("");
              onChange({ q: "" });
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-md transition cursor-pointer"
            title="Clear search"
          >
            <FiX className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 2. Filter Controls (Compact filter pills & Clear button) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Content Type Filter Pills */}
        <div className="flex items-center gap-1 p-1 bg-gray-50 dark:bg-zinc-800/60 border border-gray-200 dark:border-zinc-700/60 rounded-xl">
          {TYPES.map((t) => {
            const active = filters.type === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onChange({ type: t.key })}
                className={`px-3.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-purple-600 text-white shadow-xs"
                    : "text-gray-600 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Clear Filters Button */}
        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="text-xs text-purple-600 dark:text-purple-400 hover:text-purple-700 font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-purple-50 dark:hover:bg-purple-950/30 transition cursor-pointer"
          >
            <FiX className="w-3.5 h-3.5" />
            <span>Clear all</span>
          </button>
        )}
      </div>

      {/* 3. Selected Tags as Removable Chips */}
      {filters.tags?.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[var(--border-main)]/60">
          <span className="text-[11px] font-semibold text-[var(--muted-text)] flex items-center gap-1">
            <FiTag className="w-3 h-3 text-purple-400" />
            Selected:
          </span>
          {filters.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-600/15 text-purple-400 border border-purple-500/30 animate-fade-in"
            >
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="hover:text-white hover:bg-purple-600 p-0.5 rounded-full transition cursor-pointer"
                title={`Remove #${tag}`}
              >
                <FiX className="w-2.5 h-2.5 stroke-[2.5]" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 4. Popular Tag Suggestions (Compact chips) */}
      {popularTags.length > 0 && (!filters.tags || filters.tags.length === 0) && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] text-[var(--muted-text)] font-medium">
            Popular:
          </span>
          {popularTags.slice(0, 5).map(({ tag }) => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-medium text-[var(--muted-text)] bg-[var(--surface-soft)] border border-[var(--border-main)] hover:border-purple-500/40 hover:text-purple-400 transition cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* 5. Result Count Hint */}
      {hasFilters && typeof resultCount === "number" && (
        <div className="text-[11px] text-[var(--muted-text)] pt-1">
          {resultCount} {resultCount === 1 ? "post" : "posts"} match your filters
        </div>
      )}
    </div>
  );
}

export default PostFilters;
