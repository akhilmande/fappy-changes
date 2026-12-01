import { useEffect, useState, useMemo, useCallback } from "react";
import { useSelector } from "react-redux";
import { useOutletContext, Link } from "react-router-dom";
import { creatorApi, availabilityApi } from "../../api/client";
import { subscribeSocketEvent } from "../../services/socket";
import CreatorDiscoveryCard from "../../components/CreatorDiscoveryCard";
import FeaturedCreatorCard from "../../components/FeaturedCreatorCard";
import {
  FiSearch,
  FiX,
  FiVideo,
  FiMessageSquare,
  FiRadio,
  FiStar,
  FiUsers,
  FiCompass,
  FiRefreshCw,
  FiSliders,
} from "react-icons/fi";

function FanOnline() {
  const { token } = useSelector((state) => state.auth);
  const { profile } = useOutletContext() || {};

  const [allCreators, setAllCreators] = useState([]);
  const [topCreators, setTopCreators] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Search & Filter controls
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all"); // "all" | "online" | "calls" | "top"
  const [sortBy, setSortBy] = useState("popular"); // "popular" | "rate_asc" | "rate_desc" | "nearest"

  // Fetch all real platform creators & top creators
  const fetchDiscoveryData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [listRes, topRes, onlineRes] = await Promise.allSettled([
        creatorApi.list({ onboarded: true, limit: 100 }),
        creatorApi.top({ limit: 4 }),
        availabilityApi.online(token, { limit: 100 }),
      ]);

      const onlines =
        onlineRes.status === "fulfilled"
          ? onlineRes.value.data?.data?.creators || []
          : [];
      const onlineStatusById = new Map(
        onlines.map((c) => [c.userId || c.id, c.status || "online"])
      );
      setOnlineUserIds(new Set(onlineStatusById.keys()));

      if (listRes.status === "fulfilled") {
        const list = listRes.value.data?.data?.creators || [];
        setAllCreators(
          list.map((c) =>
            onlineStatusById.has(c.userId)
              ? { ...c, isOnline: true, status: onlineStatusById.get(c.userId) }
              : c
          )
        );
      }

      if (topRes.status === "fulfilled") {
        const tops = topRes.value.data?.data?.creators || [];
        setTopCreators(tops);
      }
    } catch {
      setError("Failed to load creators. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchDiscoveryData();
  }, [fetchDiscoveryData]);

  // Real-time socket presence sync
  useEffect(() => {
    const handleAvailabilityUpdate = ({ userId, isOnline, status }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (isOnline || status === "online" || status === "streaming") {
          next.add(userId);
        } else {
          next.delete(userId);
        }
        return next;
      });

      // Update creator status in the list in place
      setAllCreators((prev) =>
        prev.map((c) =>
          c.userId === userId ? { ...c, isOnline, status } : c
        )
      );
    };

    const unsubUpdate = subscribeSocketEvent("availability:update", handleAvailabilityUpdate);
    // Resync snapshot on socket (re)connect so updates emitted during a page
    // refresh's handshake window are never missed.
    const unsubConnect = subscribeSocketEvent("connect", async () => {
      try {
        const res = await availabilityApi.online(token, { limit: 100 });
        const onlines = res.data?.data?.creators || [];
        const onlineStatusById = new Map(
          onlines.map((c) => [c.userId || c.id, c.status || "online"])
        );
        setOnlineUserIds(new Set(onlineStatusById.keys()));
        setAllCreators((prev) =>
          prev.map((c) =>
            onlineStatusById.has(c.userId)
              ? { ...c, isOnline: true, status: onlineStatusById.get(c.userId) }
              : { ...c, isOnline: false, status: "offline" }
          )
        );
      } catch {
        // best-effort resync
      }
    });

    return () => {
      unsubUpdate();
      unsubConnect();
    };
  }, [token]);

  // Filter & search logic
  const filteredCreators = useMemo(() => {
    let result = [...allCreators];

    // 1. Text search match (name, bio, country)
    const q = searchQuery.toLowerCase().trim();
    if (q) {
      result = result.filter((c) => {
        const name = (c.user?.name || "").toLowerCase();
        const bio = (c.bio || "").toLowerCase();
        const country = (c.country || "").toLowerCase();
        return name.includes(q) || bio.includes(q) || country.includes(q);
      });
    }

    // 2. Active filter tabs
    if (activeFilter === "online") {
      result = result.filter(
        (c) =>
          onlineUserIds.has(c.userId) ||
          c.isOnline ||
          (c.status && c.status !== "offline")
      );
    } else if (activeFilter === "calls") {
      result = result.filter((c) => Number(c.ratePerMinute) > 0);
    } else if (activeFilter === "top") {
      result = result.filter((c) => (c.followerCount || 0) > 0);
    }

    // 3. Sorting
    if (sortBy === "popular") {
      result.sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0));
    } else if (sortBy === "rate_asc") {
      result.sort(
        (a, b) => Number(a.ratePerMinute || 0) - Number(b.ratePerMinute || 0)
      );
    } else if (sortBy === "rate_desc") {
      result.sort(
        (a, b) => Number(b.ratePerMinute || 0) - Number(a.ratePerMinute || 0)
      );
    }

    return result;
  }, [allCreators, onlineUserIds, searchQuery, activeFilter, sortBy]);

  const onlineCount = onlineUserIds.size;

  return (
    <div className="w-full pb-14 select-none">
      {/* ─────────────────────────────────────────────────────────────
          1. PREMIUM PAGE HEADER
      ───────────────────────────────────────────────────────────── */}
      <header className="pt-2 pb-6 sm:pb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider text-purple-700 dark:text-purple-300 bg-purple-500/10 border border-purple-500/20 mb-2.5">
              <span>DISCOVER</span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Find creators you'll love
            </h1>

            <p className="text-sm sm:text-base text-[var(--muted-text)] mt-1.5 max-w-2xl leading-relaxed">
              Connect with creators, explore their content, and book private 1:1 experiences.
            </p>
          </div>

          {/* Platform Discovery Badge */}
          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            {onlineCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{onlineCount} Online Now</span>
              </span>
            )}
            <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-soft)] text-[var(--muted-text)] border border-[var(--border-main)]">
              {allCreators.length} Verified Creators
            </span>
          </div>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. FAPPY EXPERIENCE HIGHLIGHT STRIP (Platform Differentiator)
      ───────────────────────────────────────────────────────────── */}
      <section className="mb-8 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-purple-500/5 via-indigo-500/5 to-purple-500/5 border border-purple-500/15">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-left">
          <div className="flex items-center gap-2.5 p-2 rounded-xl">
            <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FiVideo className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-primary)] block">Private 1:1 Calls</span>
              <span className="text-[11px] text-[var(--muted-text)]">Live video & audio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-2 rounded-xl">
            <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FiMessageSquare className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-primary)] block">Direct Messaging</span>
              <span className="text-[11px] text-[var(--muted-text)]">Encrypted 1-on-1 chat</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-2 rounded-xl">
            <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FiRadio className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-primary)] block">Live Streams</span>
              <span className="text-[11px] text-[var(--muted-text)]">Interactive broadcasts</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-2 rounded-xl">
            <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FiStar className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-primary)] block">Exclusive Content</span>
              <span className="text-[11px] text-[var(--muted-text)]">Posts & subscriptions</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          3. DISCOVERY CONTROLS / TOOLBAR
      ───────────────────────────────────────────────────────────── */}
      <section className="mb-8 space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md flex items-center bg-[var(--surface-main)] border border-[var(--border-main)] focus-within:border-purple-500 focus-within:ring-2 focus-within:ring-purple-500/20 rounded-xl px-3.5 py-2.5 transition-all shadow-2xs">
            <FiSearch className="w-4 h-4 text-[var(--muted-text)] shrink-0 mr-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search creators by name, bio, or specialty…"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--muted-text)] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer ml-1"
                aria-label="Clear search"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <span className="text-xs text-[var(--muted-text)] font-medium hidden sm:inline">Sort:</span>
            <div className="flex items-center bg-[var(--surface-main)] border border-[var(--border-main)] rounded-xl px-2.5 py-1.5 shadow-2xs">
              <FiSliders className="w-3.5 h-3.5 text-[var(--muted-text)] mr-1.5" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
              >
                <option value="popular">Most Followed</option>
                <option value="rate_asc">Lowest Call Rate</option>
                <option value="rate_desc">Highest Call Rate</option>
              </select>
            </div>
          </div>
        </div>

        {/* Filter Chips Toolbar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border ${
              activeFilter === "all"
                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)] hover:border-purple-400 hover:text-purple-600"
            }`}
          >
            All Creators
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("online")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border ${
              activeFilter === "online"
                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)] hover:border-purple-400 hover:text-purple-600"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Online Now</span>
            {onlineCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${activeFilter === "online" ? "bg-white text-purple-600" : "bg-purple-500/10 text-purple-600"}`}>
                {onlineCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("calls")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border ${
              activeFilter === "calls"
                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)] hover:border-purple-400 hover:text-purple-600"
            }`}
          >
            <FiVideo className="w-3.5 h-3.5" />
            <span>1:1 Calls Available</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("top")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border ${
              activeFilter === "top"
                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                : "bg-[var(--surface-main)] text-[var(--text-primary)] border-[var(--border-main)] hover:border-purple-400 hover:text-purple-600"
            }`}
          >
            <FiStar className="w-3.5 h-3.5" />
            <span>Top Rated</span>
          </button>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="p-4 mb-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-between gap-3 text-sm">
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchDiscoveryData}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-red-500 text-white text-xs font-semibold cursor-pointer"
          >
            <FiRefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. FEATURED CREATORS SECTION (Real Top Followed Creators)
      ───────────────────────────────────────────────────────────── */}
      {!loading && topCreators.length > 0 && activeFilter === "all" && !searchQuery && (
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
                Featured Creators
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                Top Talent
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {topCreators.map((creator) => (
              <FeaturedCreatorCard key={creator.userId} creator={creator} />
            ))}
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5. MAIN CREATOR GRID: "Explore Creators"
      ───────────────────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
              Explore Creators
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--surface-soft)] text-[var(--muted-text)] border border-[var(--border-main)]">
              {filteredCreators.length}
            </span>
          </div>

          {searchQuery && (
            <span className="text-xs text-[var(--muted-text)]">
              Showing results for "{searchQuery}"
            </span>
          )}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 flex flex-col justify-between animate-pulse"
              >
                <div className="h-40 rounded-xl bg-purple-500/10 w-full mb-3" />
                <div className="space-y-2">
                  <div className="h-4 w-32 bg-purple-500/10 rounded" />
                  <div className="h-3 w-48 bg-purple-500/10 rounded" />
                </div>
                <div className="h-8 w-full bg-purple-500/10 rounded-xl mt-4" />
              </div>
            ))}
          </div>
        ) : filteredCreators.length === 0 ? (
          /* ─────────────────────────────────────────────────────────
              COMPACT POLISHED EMPTY STATE
          ───────────────────────────────────────────────────────── */
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] p-8 sm:p-10 text-center flex flex-col items-center justify-center shadow-2xs my-4 animate-fadeIn">
            <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-3">
              <FiCompass className="w-7 h-7" />
            </div>

            <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)]">
              {activeFilter === "online"
                ? "No creators are online right now"
                : searchQuery
                ? `No creators found matching "${searchQuery}"`
                : "No creators match your current filter"}
            </h3>

            <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mt-1.5 mb-5 leading-relaxed">
              {activeFilter === "online"
                ? "Creators usually become more active during peak hours. You can explore all verified creators anytime."
                : "Try resetting your search or adjusting your filters to see more creators."}
            </p>

            <button
              type="button"
              onClick={() => {
                setActiveFilter("all");
                setSearchQuery("");
                setSortBy("popular");
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 transition cursor-pointer shadow-sm shadow-purple-500/20"
            >
              Explore All Creators
            </button>
          </div>
        ) : (
          /* Main Uniform Responsive Creator Grid (3-4 desktop, 2 tablet, 1 mobile) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
            {filteredCreators.map((creator) => (
              <CreatorDiscoveryCard
                key={creator.userId}
                creator={creator}
                isOnline={onlineUserIds.has(creator.userId)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default FanOnline;
