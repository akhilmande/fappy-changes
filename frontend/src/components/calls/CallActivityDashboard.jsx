import { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { callsApi } from "../../api/client";
import { callPoints, totalCallPoints, formatDuration } from "../../utils/billing";

// Icons
import {
  FiVideo,
  FiPhoneCall,
  FiPhone,
  FiRadio,
  FiSearch,
  FiX,
  FiCheck,
  FiClock,
  FiCalendar,
  FiAlertCircle,
  FiRefreshCw,
  FiArrowRight,
  FiChevronRight,
  FiFilter,
  FiUser,
  FiMessageSquare,
  FiExternalLink,
  FiCreditCard,
  FiActivity,
  FiSliders,
} from "react-icons/fi";
import { IoSparkles, IoWalletOutline } from "react-icons/io5";

// Initials resolution for avatar fallbacks
const getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Friendly relative date and time formatting
const formatCallDate = (dateStr) => {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;

  const dateFormatted = date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
  return `${dateFormatted}, ${timeStr}`;
};

// Whole points formatting with strict zero rule ("0 pts", never "+0 pts" or "-0 pts")
const formatPointsText = (pts, isCreator) => {
  const num = Math.round(Number(pts) || 0);
  if (num === 0) return "0 pts";
  if (isCreator) return `+${num.toLocaleString()} pts`;
  return `-${num.toLocaleString()} pts`;
};

export default function CallActivityDashboard({
  mode = "fan", // "fan" | "creator"
  profile = null,
  initialCallHistory = [],
}) {
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const isCreator = mode === "creator";

  // Data & loading state
  const [calls, setCalls] = useState(initialCallHistory || []);
  const [loading, setLoading] = useState(!initialCallHistory || initialCallHistory.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "completed" | "missed" | "cancelled"
  const [typeFilter, setTypeFilter] = useState("all"); // "all" | "private" | "audio" | "livestream"
  const [dateFilter, setDateFilter] = useState("all"); // "all" | "today" | "week" | "month"

  // Selected call for the details drawer
  const [selectedCall, setSelectedCall] = useState(null);

  // Sync initialCallHistory if parent context updates
  useEffect(() => {
    if (initialCallHistory && initialCallHistory.length > 0) {
      setCalls(initialCallHistory);
      setLoading(false);
    }
  }, [initialCallHistory]);

  // Fetch or refresh call history from API
  const fetchHistory = useCallback(async (isManual = false) => {
    if (!token) return;
    if (isManual) setRefreshing(true);
    else if (!initialCallHistory || initialCallHistory.length === 0) setLoading(true);

    setError("");
    try {
      const { data } = await callsApi.history(token, { limit: 100 });
      const fetched = data?.data?.calls || data?.data || [];
      setCalls(Array.isArray(fetched) ? fetched : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load call history. Please check your connection and retry."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, initialCallHistory]);

  // Initial load if no calls provided by context
  useEffect(() => {
    if (!initialCallHistory || initialCallHistory.length === 0) {
      fetchHistory();
    }
  }, [fetchHistory, initialCallHistory]);

  // 1. Ledger-accurate Summary Statistics
  const summaryStats = useMemo(() => {
    const totalCalls = calls.length;

    let completedCount = 0;
    let missedCount = 0;
    let totalPoints = 0;

    calls.forEach((c) => {
      const isMissed =
        c.status === "MISSED" || c.status === "REJECTED" || c.status === "CANCELLED";
      const isCompleted =
        c.status === "ENDED" || (c.durationSec > 0 && !isMissed);

      if (isCompleted) completedCount += 1;
      if (isMissed) missedCount += 1;

      const pts = callPoints(c, isCreator ? profile : null);
      totalPoints += pts;
    });

    return {
      total: totalCalls,
      completed: completedCount,
      missed: missedCount,
      points: totalPoints,
    };
  }, [calls, isCreator, profile]);

  // 2. Filtered & Searched calls
  const filteredCalls = useMemo(() => {
    const now = new Date();
    const query = searchQuery.trim().toLowerCase();

    return calls.filter((c) => {
      // Determine peer name
      const isCaller = c.callerId === user?.id;
      const peer = isCaller ? c.callee : c.caller;
      const peerName =
        peer?.name ||
        (c.callType === "LIVESTREAM"
          ? isCreator
            ? "Livestream Broadcast"
            : "Creator Livestream"
          : isCreator
          ? "Viewer"
          : "Creator");

      // Search match
      if (query) {
        const matchesName = peerName.toLowerCase().includes(query);
        const matchesType =
          (c.callType === "PRIVATE_CALL" && "video call".includes(query)) ||
          (c.callType === "AUDIO_CALL" && "audio call".includes(query)) ||
          (c.callType === "LIVESTREAM" && "livestream".includes(query));
        const matchesStatus = (c.status || "").toLowerCase().includes(query);
        if (!matchesName && !matchesType && !matchesStatus) return false;
      }

      // Status match
      if (statusFilter === "completed") {
        const isCompleted =
          c.status === "ENDED" ||
          (c.durationSec > 0 &&
            c.status !== "MISSED" &&
            c.status !== "REJECTED" &&
            c.status !== "CANCELLED");
        if (!isCompleted) return false;
      } else if (statusFilter === "missed") {
        if (c.status !== "MISSED") return false;
      } else if (statusFilter === "cancelled") {
        if (c.status !== "CANCELLED" && c.status !== "REJECTED") return false;
      }

      // Type match
      if (typeFilter === "private" && c.callType !== "PRIVATE_CALL") return false;
      if (typeFilter === "audio" && c.callType !== "AUDIO_CALL") return false;
      if (typeFilter === "livestream" && c.callType !== "LIVESTREAM") return false;

      // Date match
      if (dateFilter !== "all" && c.createdAt) {
        const callDate = new Date(c.createdAt);
        const diffMs = now.getTime() - callDate.getTime();
        const diffDays = diffMs / (1000 * 3600 * 24);

        if (dateFilter === "today" && callDate.toDateString() !== now.toDateString()) {
          return false;
        }
        if (dateFilter === "week" && diffDays > 7) {
          return false;
        }
        if (dateFilter === "month" && diffDays > 30) {
          return false;
        }
      }

      return true;
    });
  }, [calls, searchQuery, statusFilter, typeFilter, dateFilter, user?.id, isCreator]);

  // Helper to resolve peer info for a given call
  const getCallPeerInfo = (call) => {
    const isCaller = call.callerId === user?.id;
    const peer = isCaller ? call.callee : call.caller;
    const peerName =
      peer?.name ||
      (call.callType === "LIVESTREAM"
        ? isCreator
          ? "Livestream Session"
          : "Creator Livestream"
        : isCreator
        ? "Viewer"
        : "Creator");
    const peerId = isCaller ? call.calleeId : call.callerId;
    const peerAvatar = peer?.avatarUrl || null;

    return { peer, peerName, peerId, peerAvatar };
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-in fade-in duration-200">
      
      {/* ========================================================
          1. HEADER SECTION
         ======================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[var(--border-main)]/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            {isCreator ? "Call Activity" : "My Calls"}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1">
            {isCreator
              ? "Track your private 1-on-1 calls, sessions, and creator earnings."
              : "Manage your private conversations, video sessions, and call activity."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchHistory(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:bg-[var(--surface-soft)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-xs disabled:opacity-60"
            title="Refresh call activity"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-purple-600" : ""}`} />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <FiAlertCircle className="w-5 h-5 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchHistory(true)}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* ========================================================
          2. SUMMARY STATISTICS CARDS (4 Columns)
         ======================================================== */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Card 1: Total Calls */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--muted-text)]">Total Calls</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
              <FiPhoneCall className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
            {loading ? <span className="inline-block w-12 h-7 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse" /> : summaryStats.total}
          </div>
          <span className="text-[11px] text-[var(--muted-text)] mt-1">All recorded sessions</span>
        </div>

        {/* Card 2: Completed Calls */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--muted-text)]">Completed</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <FiCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
            {loading ? <span className="inline-block w-12 h-7 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse" /> : summaryStats.completed}
          </div>
          <span className="text-[11px] text-[var(--muted-text)] mt-1">Connected & ended</span>
        </div>

        {/* Card 3: Missed / Unanswered */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--muted-text)]">Missed</span>
            <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <FiPhone className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400">
            {loading ? <span className="inline-block w-12 h-7 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse" /> : summaryStats.missed}
          </div>
          <span className="text-[11px] text-[var(--muted-text)] mt-1">Unanswered calls</span>
        </div>

        {/* Card 4: Points Spent / Earned */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--muted-text)]">
              {isCreator ? "Points Earned" : "Points Spent"}
            </span>
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isCreator ? "bg-amber-500/10 text-amber-600" : "bg-purple-500/10 text-purple-600"}`}>
              <IoWalletOutline className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-2xl sm:text-3xl font-black ${isCreator ? "text-amber-600 dark:text-amber-400" : summaryStats.points > 0 ? "text-purple-600 dark:text-purple-400" : "text-[var(--text-primary)]"}`}>
            {loading ? (
              <span className="inline-block w-16 h-7 bg-zinc-200 dark:bg-zinc-800 rounded-md animate-pulse" />
            ) : (
              formatPointsText(summaryStats.points, isCreator)
            )}
          </div>
          <span className="text-[11px] text-[var(--muted-text)] mt-1">
            {isCreator ? "Net private call revenue" : "Total calling points used"}
          </span>
        </div>
      </section>

      {/* ========================================================
          3. SEARCH & FILTERS TOOLBAR
         ======================================================== */}
      <section className="p-4 sm:p-4.5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-xs space-y-3">
        {/* Row 1: Search & Type filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative flex-1 max-w-md">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isCreator ? "Search by viewer name or type…" : "Search by creator name or type…"}
              className="w-full pl-10 pr-9 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--muted-text)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[var(--muted-text)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Type Pill Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {[
              { id: "all", label: "All Types", icon: FiSliders },
              { id: "private", label: "Video Call", icon: FiVideo },
              { id: "audio", label: "Audio Call", icon: FiPhoneCall },
              { id: "livestream", label: "Livestreams", icon: FiRadio },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-purple-600 text-white shadow-xs"
                      : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--border-main)]/50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Status & Date Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--border-main)]/60 text-xs">
          {/* Status buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] mr-1 hidden sm:inline">
              Status:
            </span>
            {[
              { id: "all", label: "All Status" },
              { id: "completed", label: "Completed" },
              { id: "missed", label: "Missed" },
              { id: "cancelled", label: "Cancelled" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer text-xs ${
                  statusFilter === st.id
                    ? "bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Date range dropdown or pills */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] mr-1 hidden sm:inline">
              Date:
            </span>
            {[
              { id: "all", label: "All Time" },
              { id: "today", label: "Today" },
              { id: "week", label: "This Week" },
              { id: "month", label: "This Month" },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDateFilter(d.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer text-xs ${
                  dateFilter === d.id
                    ? "bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)]"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================
          4. CALL ACTIVITY LIST
         ======================================================== */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-2">
            <FiActivity className="w-3.5 h-3.5 text-purple-600" />
            <span>Call Sessions ({filteredCalls.length})</span>
          </h2>
          {(searchQuery || statusFilter !== "all" || typeFilter !== "all" || dateFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
                setTypeFilter("all");
                setDateFilter("all");
              }}
              className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="p-4 sm:p-4.5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                  <div className="space-y-2 flex-1 max-w-sm">
                    <div className="w-36 h-4 bg-zinc-200 dark:bg-zinc-800 rounded" />
                    <div className="w-24 h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded" />
                  </div>
                </div>
                <div className="w-20 h-4 bg-zinc-200 dark:bg-zinc-800 rounded hidden sm:block" />
                <div className="w-20 h-6 bg-zinc-200 dark:bg-zinc-800 rounded-full" />
                <div className="w-16 h-5 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
            ))}
          </div>
        ) : filteredCalls.length === 0 ? (
          /* Empty State */
          <div className="p-8 sm:p-12 rounded-3xl border border-[var(--border-main)] bg-[var(--surface-card)] text-center space-y-4 shadow-xs">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-600 flex items-center justify-center">
              <FiPhoneCall className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)]">
                {calls.length === 0 ? "No calls yet" : "No matching calls found"}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--muted-text)] leading-relaxed">
                {calls.length === 0
                  ? isCreator
                    ? "Your private creator calls and live broadcasts will appear here once initiated."
                    : "Your private 1-on-1 calls with creators will appear here once connected."
                  : "No call records matched your current search or filter criteria. Try resetting them."}
              </p>
            </div>
            <div className="pt-2">
              {calls.length === 0 ? (
                <button
                  type="button"
                  onClick={() => navigate(isCreator ? "/creator" : "/fan")}
                  className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-purple-600 hover:bg-purple-700 shadow-sm transition cursor-pointer"
                >
                  {isCreator ? "Go to Creator Dashboard" : "Discover Creators"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setTypeFilter("all");
                    setDateFilter("all");
                  }}
                  className="px-4 py-2 rounded-xl font-semibold text-xs border border-[var(--border-main)] hover:bg-[var(--surface-soft)] text-[var(--text-primary)] transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Structured Activity Rows */
          <div className="space-y-2.5">
            {filteredCalls.map((call) => {
              const { peerName, peerId, peerAvatar } = getCallPeerInfo(call);
              const isVideo = call.callType === "PRIVATE_CALL";
              const isAudio = call.callType === "AUDIO_CALL";
              const isLivestream = call.callType === "LIVESTREAM";

              const isMissed =
                call.status === "MISSED" ||
                call.status === "REJECTED" ||
                call.status === "CANCELLED";
              const isEnded =
                call.status === "ENDED" || (call.durationSec > 0 && !isMissed);
              const isLive = call.status === "LIVE" || call.status === "ACCEPTED";

              // Ledger points
              const pts = callPoints(call, isCreator ? profile : null);

              // Call type icon & label
              const TypeIcon = isLivestream ? FiRadio : isAudio ? FiPhoneCall : FiVideo;
              const typeLabel = isLivestream
                ? "Livestream"
                : isAudio
                ? "Audio Call"
                : "Video Call";

              return (
                <div
                  key={call.id}
                  onClick={() => setSelectedCall(call)}
                  className="p-3.5 sm:p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/40 transition-all cursor-pointer group shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                >
                  {/* Left Side: Avatar + Peer Identity + Call Type */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Avatar with Type Icon Badge */}
                    <div className="relative shrink-0">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border border-[var(--border-main)] bg-[var(--surface-soft)] flex items-center justify-center ring-2 ring-purple-500/15">
                        {peerAvatar ? (
                          <img
                            src={peerAvatar}
                            alt={peerName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className={`w-full h-full flex items-center justify-center font-bold text-xs sm:text-sm text-white ${isLivestream ? "bg-gradient-to-tr from-pink-600 to-rose-600" : isAudio ? "bg-gradient-to-tr from-indigo-600 to-blue-600" : "bg-gradient-to-tr from-purple-600 to-violet-600"}`}>
                            {getInitials(peerName)}
                          </div>
                        )}
                      </div>
                      <span className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center text-white border-2 border-[var(--surface-card)] text-[10px] ${isLivestream ? "bg-pink-600" : isAudio ? "bg-indigo-600" : "bg-purple-600"}`}>
                        <TypeIcon className="w-2.5 h-2.5" />
                      </span>
                    </div>

                    {/* Peer Name & Call Meta */}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate group-hover:text-purple-600 transition">
                          {peerName}
                        </h3>
                        {!isLivestream && (
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-purple-600 text-white text-[8px] shrink-0" title="Verified User">
                            ✓
                          </span>
                        )}
                        {isLivestream && (
                          <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-pink-500/10 text-pink-600 border border-pink-500/20">
                            STREAM
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-text)] font-medium">
                        <span className="inline-flex items-center gap-1">
                          <TypeIcon className="w-3 h-3 text-purple-600" />
                          <span>{typeLabel}</span>
                        </span>
                        <span>•</span>
                        <span>{formatCallDate(call.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Side: Duration + Status Badge + Points + View Arrow */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-main)]/50">
                    {/* Duration */}
                    <div className="text-left sm:text-right">
                      {isMissed ? (
                        <span className="text-xs text-rose-500 font-medium">
                          Not connected
                        </span>
                      ) : call.durationSec > 0 ? (
                        <div className="space-y-0.5">
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] block">
                            {formatDuration(call.durationSec)}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider text-[var(--muted-text)] block">
                            Duration
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--muted-text)]">—</span>
                      )}
                    </div>

                    {/* Status Pill */}
                    <div>
                      {isEnded ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          <FiCheck className="w-3 h-3" />
                          <span>COMPLETED</span>
                        </span>
                      ) : isMissed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                          <FiPhone className="w-3 h-3" />
                          <span>{call.status === "MISSED" ? "MISSED" : "CANCELLED"}</span>
                        </span>
                      ) : isLive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 animate-pulse">
                          <span>● LIVE NOW</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/20">
                          {call.status}
                        </span>
                      )}
                    </div>

                    {/* Points Spent / Earned */}
                    <div className="text-right min-w-[75px]">
                      <span className={`text-xs sm:text-sm font-extrabold block ${isCreator ? (pts > 0 ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-primary)]") : (pts > 0 ? "text-purple-600 dark:text-purple-400" : "text-[var(--text-primary)]")}`}>
                        {formatPointsText(pts, isCreator)}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--muted-text)] block">
                        {isCreator ? "Earned" : "Spent"}
                      </span>
                    </div>

                    {/* View Details Chevron */}
                    <div className="text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition hidden sm:block">
                      <FiChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ========================================================
          5. CALL DETAILS DRAWER / MODAL
         ======================================================== */}
      {selectedCall && (() => {
        const { peer, peerName, peerId, peerAvatar } = getCallPeerInfo(selectedCall);
        const isVideo = selectedCall.callType === "PRIVATE_CALL";
        const isAudio = selectedCall.callType === "AUDIO_CALL";
        const isLivestream = selectedCall.callType === "LIVESTREAM";

        const isMissed =
          selectedCall.status === "MISSED" ||
          selectedCall.status === "REJECTED" ||
          selectedCall.status === "CANCELLED";
        const isEnded =
          selectedCall.status === "ENDED" ||
          (selectedCall.durationSec > 0 && !isMissed);

        const pts = callPoints(selectedCall, isCreator ? profile : null);
        const TypeIcon = isLivestream ? FiRadio : isAudio ? FiPhoneCall : FiVideo;
        const typeLabel = isLivestream
          ? "Livestream Session"
          : isAudio
          ? "Private Audio Call"
          : "Private Video Call";

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center sm:justify-end p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setSelectedCall(null)}
          >
            <div
              className="w-full sm:max-w-md h-full sm:h-auto sm:max-h-[90vh] bg-[var(--surface-card)] border-l sm:border border-[var(--border-main)] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-6 py-4.5 border-b border-[var(--border-main)] bg-[var(--surface-soft)]/50">
                <div className="flex items-center gap-2">
                  <TypeIcon className="w-5 h-5 text-purple-600" />
                  <h3 className="font-bold text-base text-[var(--text-primary)]">
                    Call Session Details
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCall(null)}
                  className="p-1.5 rounded-full text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                  aria-label="Close"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                {/* Peer Card */}
                <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]/60 flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full overflow-hidden border border-[var(--border-main)] bg-[var(--surface-card)] shrink-0 flex items-center justify-center">
                    {peerAvatar ? (
                      <img
                        src={peerAvatar}
                        alt={peerName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-purple-600 to-indigo-600 text-white font-bold text-base flex items-center justify-center">
                        {getInitials(peerName)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-base text-[var(--text-primary)] truncate">
                        {peerName}
                      </h4>
                      <span className="w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] flex items-center justify-center shrink-0">
                        ✓
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted-text)] mt-0.5">
                      {isCreator ? "Platform Supporter" : "Verified Creator"}
                    </p>
                  </div>
                </div>

                {/* Status & Type Banner */}
                <div className="flex items-center justify-between p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)]">
                  <span className="text-xs font-semibold text-[var(--muted-text)]">
                    Session Status
                  </span>
                  {isEnded ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      ✓ Completed
                    </span>
                  ) : isMissed ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                      Missed Call
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-zinc-500/10 text-zinc-600 border border-zinc-500/20">
                      {selectedCall.status}
                    </span>
                  )}
                </div>

                {/* Key Metadata Grid */}
                <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] space-y-3 text-xs">
                  <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                    <span className="text-[var(--muted-text)]">Call Type</span>
                    <span className="font-bold text-[var(--text-primary)]">{typeLabel}</span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                    <span className="text-[var(--muted-text)]">Date & Time</span>
                    <span className="font-bold text-[var(--text-primary)]">
                      {formatCallDate(selectedCall.createdAt)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                    <span className="text-[var(--muted-text)]">Call Duration</span>
                    <span className="font-bold text-[var(--text-primary)]">
                      {isMissed ? "0s (Not connected)" : formatDuration(selectedCall.durationSec)}
                    </span>
                  </div>

                  {selectedCall.rateSnapshotPerMinute != null && !isLivestream && (
                    <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                      <span className="text-[var(--muted-text)]">Rate Snapshot</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {selectedCall.rateSnapshotPerMinute} pts/min
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between pt-1 font-bold text-sm">
                    <span className="text-[var(--text-primary)]">
                      {isCreator ? "Total Points Earned" : "Total Points Spent"}
                    </span>
                    <span className={isCreator ? "text-amber-600 dark:text-amber-400" : "text-purple-600 dark:text-purple-400"}>
                      {formatPointsText(pts, isCreator)}
                    </span>
                  </div>
                </div>

                {/* Missed Call Notice */}
                {isMissed && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs leading-relaxed flex items-start gap-2.5">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      This call was not connected or concluded before initiation. No calling points were deducted or credited.
                    </span>
                  </div>
                )}
              </div>

              {/* Drawer Footer Actions */}
              <div className="p-4.5 border-t border-[var(--border-main)] bg-[var(--surface-soft)]/40 flex items-center gap-2.5">
                {!isCreator && peerId && !isLivestream && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCall(null);
                      navigate(`/creators/${peerId}`);
                    }}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <FiUser className="w-3.5 h-3.5" />
                    <span>View Creator Profile</span>
                  </button>
                )}

                {isCreator && !isLivestream && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCall(null);
                      navigate("/messages");
                    }}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <FiMessageSquare className="w-3.5 h-3.5" />
                    <span>Message Fan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedCall(null)}
                  className="py-2.5 px-4 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
