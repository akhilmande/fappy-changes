import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useRealTimeCreators } from "../../hooks/useRealTimeCreators";
import CreatorListCard from "../../components/CreatorListCard";
import { fetchSubscription } from "../../features/subscription/subscriptionSlice";
import { fetchWallet, startTopUpPayment } from "../../features/wallet/walletSlice";
import { toastShown } from "../../features/ui/toastSlice";
import {
  FiTrendingUp,
  FiStar,
  FiCheckCircle,
  FiSearch,
  FiX,
  FiRadio,
  FiPhone,
  FiMessageSquare,
  FiGrid,
  FiPlus,
  FiZap,
  FiFilter,
  FiUsers,
} from "react-icons/fi";
import { IoWalletOutline, IoSparkles } from "react-icons/io5";

// VIP Subscription banner for the viewer
function SubscriptionBanner() {
  const dispatch = useDispatch();
  const { isActive, loaded, subscription } = useSelector(
    (state) => state.subscription
  );

  useEffect(() => {
    dispatch(fetchSubscription());
  }, [dispatch]);

  if (!loaded) return null;

  if (isActive) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-teal-950/20 to-[var(--surface-card)] p-4 sm:p-5 mb-6 shadow-lg shadow-emerald-950/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <FiCheckCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                  VIP All-Access Active
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Subscribed
                </span>
              </div>
              <p className="text-xs text-[var(--muted-text)] mt-0.5">
                Enjoy full access to premium feeds, creator livestreams & discounted 1-on-1 private calls.
              </p>
            </div>
          </div>
          <Link
            to="/fan/subscription"
            className="self-start sm:self-auto px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-soft)] hover:bg-[var(--surface-input)] border border-[var(--border-main)] text-[var(--text-primary)] transition-all shrink-0 no-underline"
          >
            Manage Membership
          </Link>
        </div>
      </div>
    );
  }

  return (
   <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-r from-purple-700 to-indigo-600 p-4 sm:p-5 mb-6 shadow-xl shadow-purple-950/10">
      <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 shrink-0 shadow-inner">
            <IoSparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-sm sm:text-base text-white">
                Unlock Everything with VIP Pass
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-300 text-amber-950 border border-amber-200">
                PRO PASS
              </span>
            </div>
            <p className="text-xs text-white/90 mt-0.5">
              One platform subscription unlocks all creator media feeds, livestreams & direct priority messaging.
            </p>
          </div>
        </div>
        <Link
          to="/fan/subscription"
          className="self-start sm:self-auto px-5 py-2.5 rounded-xl text-xs font-bold text-purple-700 bg-white hover:bg-purple-50 shadow-md transition-all shrink-0 no-underline"
        >
          Subscribe Now
        </Link>
      </div>
    </div>

  );

}

// Shimmer skeleton when loading creators
function CreatorSkeletonCard() {
  return (
    <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-4 flex flex-col justify-between animate-pulse">
      <div>
        <div className="flex items-start gap-3.5">
          <div className="w-16 h-16 rounded-full bg-[var(--surface-soft)] shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-4 bg-[var(--surface-soft)] rounded w-3/4" />
            <div className="h-3 bg-[var(--surface-soft)] rounded w-1/2" />
            <div className="h-3 bg-[var(--surface-soft)] rounded w-full" />
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex justify-between">
          <div className="h-4 bg-[var(--surface-soft)] rounded w-1/4" />
          <div className="h-4 bg-[var(--surface-soft)] rounded w-1/3" />
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex gap-2">
        <div className="h-9 bg-[var(--surface-soft)] rounded-xl w-24" />
        <div className="h-9 bg-[var(--surface-soft)] rounded-xl flex-1" />
      </div>
    </div>
  );
}

function FanMain() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, token } = useSelector((state) => state.auth);
  const { balance, loading: walletLoading } = useSelector((state) => state.wallet);
  const totalUnread = useSelector((state) =>
    Object.values(state.dms.unreadByConversationId).reduce(
      (sum, n) => sum + (n || 0),
      0
    )
  );

  const { creators, loading, error } = useRealTimeCreators(null, "all");

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'live' | 'online' | 'top'
  const [sortBy, setSortBy] = useState("recommended"); // 'recommended' | 'price_asc' | 'price_desc' | 'popular'

  useEffect(() => {
    dispatch(fetchWallet());
  }, [dispatch]);

  // Handle Quick Top-Up directly from the viewer dashboard
  const handleTopUp = () => {
    if (walletLoading) return;

    const pointsInput = window.prompt(
      "How many points would you like to add? (1 point = ₹1)",
      "100"
    );
    if (pointsInput == null) return;
    const points = Number.parseInt(pointsInput, 10);
    if (!Number.isInteger(points) || points <= 0) {
      dispatch(
        toastShown({
          type: "error",
          message: "Enter a positive whole number of points.",
        })
      );
      return;
    }

    const mobile = (
      window.prompt("Enter your 10-digit mobile number for the payment", "") || ""
    ).trim();
    if (!/^\d{10}$/.test(mobile)) {
      dispatch(
        toastShown({
          type: "error",
          message: "A valid 10-digit mobile number is required.",
        })
      );
      return;
    }

    dispatch(startTopUpPayment({ points, mobile }))
      .unwrap()
      .then(({ paymentUrl, orderId }) => {
        sessionStorage.setItem("pending_topup_order", orderId);
        window.location.assign(paymentUrl);
      })
      .catch((err) =>
        dispatch(
          toastShown({
            type: "error",
            message:
              typeof err === "string" ? err : "Could not start payment",
          })
        )
      );
  };

  // Compute live counts
  const liveCount = useMemo(
    () => creators.filter((c) => c.status === "streaming").length,
    [creators]
  );
  const onlineCount = useMemo(
    () =>
      creators.filter(
        (c) =>
          c.status === "online" ||
          (c.isOnline && c.status !== "streaming" && c.status !== "offline")
      ).length,
    [creators]
  );

  // Active / Spotlight creators for the top Story Pulse Carousel
  const spotlightCreators = useMemo(() => {
    const live = creators.filter((c) => c.status === "streaming");
    const online = creators.filter(
      (c) =>
        c.status === "online" ||
        (c.isOnline && c.status !== "streaming" && c.status !== "offline")
    );
    const rest = creators.filter(
      (c) => c.status !== "streaming" && c.status !== "online" && !c.isOnline
    );
    return [...live, ...online, ...rest].slice(0, 10);
  }, [creators]);

  // Filtered & Sorted creator list
  const filteredCreators = useMemo(() => {
    let list = [...creators];

    // Filter by tab
    if (activeTab === "live") {
      list = list.filter((c) => c.status === "streaming");
    } else if (activeTab === "online") {
      list = list.filter(
        (c) =>
          c.status === "online" ||
          (c.isOnline && c.status !== "streaming" && c.status !== "offline")
      );
    } else if (activeTab === "top") {
      list = [...list].sort(
        (a, b) => (b.followerCount || 0) - (a.followerCount || 0)
      );
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (c) =>
          c.user?.name?.toLowerCase().includes(q) ||
          c.bio?.toLowerCase().includes(q)
      );
    }

    // Sort
    if (sortBy === "price_asc") {
      list.sort((a, b) => (a.ratePerMinute || 0) - (b.ratePerMinute || 0));
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => (b.ratePerMinute || 0) - (a.ratePerMinute || 0));
    } else if (sortBy === "popular") {
      list.sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0));
    }

    return list;
  }, [creators, activeTab, searchQuery, sortBy]);

  return (
    <div className="w-full pb-10">
      {/* 1. Personalized Viewer Hero & Quick Action Bar */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-5 sm:p-6 mb-6 shadow-lg shadow-black/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Welcome User info */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={
                  user?.avatarUrl ||
                  user?.profilePicture ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    user?.name || "Fan"
                  )}&background=7c3aed&color=fff&size=96`
                }
                alt={user?.name || "Viewer"}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover ring-2 ring-purple-500/40"
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    user?.name || "Fan"
                  )}&background=7c3aed&color=fff`;
                }}
              />
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-purple-600 text-white border border-[var(--surface-card)]">
                FAN
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                  Welcome back, {user?.name || "Viewer"}! 👋
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1">
                Explore live streams, book private 1:1 calls, and support your favourite creators.
              </p>
            </div>
          </div>

          {/* Quick Metrics & Actions */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 self-start md:self-auto">
            {/* Wallet Quick Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)]">
              <IoWalletOutline className="w-4 h-4 text-purple-400" />
              <div className="flex flex-col">
                <span className="text-[10px] text-[var(--muted-text)] font-medium leading-none">
                  Balance
                </span>
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  {balance} pts
                </span>
              </div>
              <button
                type="button"
                onClick={handleTopUp}
                className="ml-1 p-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 transition"
                title="Add Points"
              >
                <FiPlus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* DMs Shortcut */}
            <Link
              to="/messages"
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-input)] text-xs font-semibold text-[var(--text-primary)] transition no-underline"
            >
              <FiMessageSquare className="w-4 h-4 text-purple-400" />
              <span>Chats</span>
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-pink-500 text-white">
                  {totalUnread}
                </span>
              )}
            </Link>

            {/* Call History */}
            <Link
              to="/fan/calls"
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-input)] text-xs font-semibold text-[var(--text-primary)] transition no-underline"
            >
              <FiPhone className="w-4 h-4 text-purple-400" />
              <span>Calls</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Top "Live & Online Stories" Carousel */}
      {spotlightCreators.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Active & Live Now
              </h3>
            </div>
            <Link
              to="/fan/live"
              className="text-xs font-semibold text-purple-400 hover:text-purple-300 transition"
            >
              View all livestreams →
            </Link>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 overflow-x-auto pb-2 scrollbar-none">
            {spotlightCreators.map((creator) => {
              const isStreaming = creator.status === "streaming";
              const isOnline =
                creator.status === "online" ||
                (creator.isOnline && !isStreaming);

              return (
                <Link
                  key={creator.userId}
                  to={`/creators/${creator.userId}`}
                  className="flex flex-col items-center gap-1.5 shrink-0 group text-inherit no-underline"
                >
                  <div className="relative">
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full p-0.5 transition-transform duration-200 group-hover:scale-105 ${
                        isStreaming
                          ? "ring-2 ring-red-500 ring-offset-2 ring-offset-[var(--surface-main)] animate-pulse"
                          : isOnline
                          ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-[var(--surface-main)]"
                          : "ring-1 ring-[var(--border-main)]"
                      }`}
                    >
                      <img
                        src={
                          creator.profilePicture ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            creator.user?.name || "C"
                          )}&background=8b5cf6&color=fff`
                        }
                        alt={creator.user?.name}
                        className="w-full h-full object-cover rounded-full"
                        onError={(e) => {
                          e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            creator.user?.name || "C"
                          )}&background=8b5cf6&color=fff`;
                        }}
                      />
                    </div>

                    {isStreaming && (
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-red-600 text-white tracking-wider animate-pulse">
                        LIVE
                      </span>
                    )}
                    {isOnline && !isStreaming && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--surface-main)]" />
                    )}
                  </div>
                  <span className="text-xs font-medium text-[var(--text-primary)] max-w-[70px] truncate text-center group-hover:text-purple-400 transition-colors">
                    {creator.user?.name || "Creator"}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Subscription Promotion / Status */}
      <SubscriptionBanner />

      {/* 4. Creator Discovery Header & Controls */}
      <section className="mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          {/* Section Heading & Live Badge */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center">
              <FiTrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight">
                Discover Creators
              </h2>
              <p className="text-xs text-[var(--muted-text)]">
                {filteredCreators.length} {filteredCreators.length === 1 ? "creator" : "creators"} available
              </p>
            </div>
          </div>

          {/* Search Input Bar */}
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
              <input
                type="text"
                placeholder="Search creator by name or bio..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none focus:border-purple-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                >
                  <FiX className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="py-2 px-3 rounded-xl text-xs sm:text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500"
            >
              <option value="recommended">Recommended</option>
              <option value="popular">Most Followed</option>
              <option value="price_asc">Rate: Low to High</option>
              <option value="price_desc">Rate: High to Low</option>
            </select>
          </div>
        </div>

        {/* Filter Pills Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "all"
                ? "bg-purple-600 text-white shadow-md shadow-purple-600/25"
                : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
            }`}
          >
            <FiGrid className="w-3.5 h-3.5" />
            All Creators ({creators.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("live")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "live"
                ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
            }`}
          >
            <FiRadio className="w-3.5 h-3.5" />
            Live Streams {liveCount > 0 && `(${liveCount})`}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("online")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "online"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Online for 1:1 Calls {onlineCount > 0 && `(${onlineCount})`}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("top")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "top"
                ? "bg-amber-600 text-white shadow-md shadow-amber-600/25"
                : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
            }`}
          >
            <FiStar className="w-3.5 h-3.5" />
            Top Rated
          </button>
        </div>
      </section>

      {/* 5. Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs sm:text-sm mb-6">
          {error}
        </div>
      )}

      {/* 6. Creator Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <CreatorSkeletonCard key={i} />
          ))}
        </div>
      ) : filteredCreators.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-10 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-center text-[var(--muted-text)] mb-3">
            <FiSearch className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-[var(--text-primary)]">
            No creators found
          </h3>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mt-1 mb-4">
            {searchQuery
              ? `No creators matching "${searchQuery}". Try different keywords or reset your filters.`
              : activeTab === "live"
              ? "There are no live broadcasts right now. Check back shortly!"
              : activeTab === "online"
              ? "No creators are available for private 1:1 calls at this moment."
              : "No creators available right now."}
          </p>
          {(searchQuery || activeTab !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveTab("all");
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white transition shadow-md shadow-purple-600/20"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredCreators.map((c) => (
            <CreatorListCard key={c.userId} creator={c} />
          ))}
        </div>
      )}
    </div>
  );
}

export default FanMain;
