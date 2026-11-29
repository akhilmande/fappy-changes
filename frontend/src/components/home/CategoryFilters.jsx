import { useRef } from "react";
import {
  FiTrendingUp,
  FiAward,
  FiUserPlus,
  FiVideo,
  FiRadio,
  FiActivity,
  FiCpu,
  FiMusic,
  FiHeart,
  FiCompass,
  FiChevronLeft,
  FiChevronRight,
  FiX,
} from "react-icons/fi";

export const CATEGORIES = [
  { id: "all", label: "All Creators", icon: FiCompass },
  { id: "trending", label: "Trending", icon: FiTrendingUp },
  { id: "popular", label: "Most Popular", icon: FiAward },
  { id: "new", label: "New Creators", icon: FiUserPlus },
  { id: "video", label: "1:1 Calls", icon: FiVideo },
  { id: "live", label: "Live Streaming", icon: FiRadio },
  { id: "fitness", label: "Fitness", icon: FiActivity },
  { id: "gaming", label: "Gaming", icon: FiCpu },
  { id: "art", label: "Art & Design", icon: FiHeart },
  { id: "music", label: "Music", icon: FiMusic },
];

function CategoryFilters({ activeCategory, onSelectCategory }) {
  const scrollContainerRef = useRef(null);

  const scroll = (direction) => {
    if (scrollContainerRef.current) {
      const amount = direction === "left" ? -240 : 240;
      scrollContainerRef.current.scrollBy({ left: amount, behavior: "smooth" });
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextIndex = (index + 1) % CATEGORIES.length;
      onSelectCategory(CATEGORIES[nextIndex].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevIndex = (index - 1 + CATEGORIES.length) % CATEGORIES.length;
      onSelectCategory(CATEGORIES[prevIndex].id);
    }
  };

  return (
    <div className="w-full py-4 my-2 relative">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs sm:text-sm font-semibold tracking-wider uppercase text-[var(--muted-text)]">
            Explore Categories
          </h3>
          {activeCategory !== "all" && (
            <button
              type="button"
              onClick={() => onSelectCategory("all")}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-400 hover:text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded-full transition"
            >
              <span>Reset</span>
              <FiX className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Scroll Arrows on Desktop */}
        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scroll("left")}
            className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-white transition"
            aria-label="Scroll left"
          >
            <FiChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll("right")}
            className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-white transition"
            aria-label="Scroll right"
          >
            <FiChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal scrolling pill list */}
      <div
        ref={scrollContainerRef}
        role="tablist"
        aria-label="Category Filters"
        className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 no-scrollbar scroll-smooth"
      >
        {CATEGORIES.map((cat, idx) => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id;

          return (
            <button
              key={cat.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              onClick={() => onSelectCategory(cat.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all duration-200 border cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-purple-400 active:scale-95 ${
                isActive
                  ? "bg-gradient-to-r from-[#8d5bff] to-[#d16bff] text-white border-transparent shadow-md shadow-purple-500/25 scale-[1.02]"
                  : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)] hover:border-purple-400/50 hover:bg-[var(--surface-soft)] hover:scale-[1.01]"
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-purple-400"}`} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default CategoryFilters;
