import { useState, useEffect, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiBell,
  FiStar,
  FiHeart,
  FiUserPlus,
  FiDollarSign,
  FiCheck,
  FiMessageSquare,
  FiCheckCircle,
  FiCalendar,
  FiExternalLink,
} from "react-icons/fi";
import { subscriptionApi, walletApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";

const NOTIFICATIONS_READ_KEY = "fappy_notifications_read_at";

export default function HomeNotificationsView({ onMarkAllRead }) {
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);

  const [filter, setFilter] = useState("all"); // 'all' | 'subscriptions' | 'wallet' | 'system'
  const [subscriptions, setSubscriptions] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [readAt, setReadAt] = useState(() => {
    return localStorage.getItem(NOTIFICATIONS_READ_KEY) || localStorage.getItem("zenvio_notifications_read_at") || null;
  });

  useEffect(() => {
    let cancelled = false;
    const fetchActivity = async () => {
      if (!token) return;
      setLoading(true);
      try {
        const [subsRes, walletRes] = await Promise.allSettled([
          subscriptionApi.mine(token),
          walletApi.transactions(token, { limit: 10 }),
        ]);

        if (!cancelled) {
          if (subsRes.status === "fulfilled") {
            setSubscriptions(subsRes.value.data?.data?.subscriptions || []);
          }
          if (walletRes.status === "fulfilled") {
            setTransactions(walletRes.value.data?.data?.transactions || []);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchActivity();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleMarkAllRead = () => {
    const nowIso = new Date().toISOString();
    setReadAt(nowIso);
    localStorage.setItem(NOTIFICATIONS_READ_KEY, nowIso);
    if (onMarkAllRead) onMarkAllRead();
    dispatch(
      toastShown({
        type: "success",
        message: "All notifications marked as read.",
      })
    );
  };

  // Build unified notification items
  const notifications = useMemo(() => {
    const items = [];

    // 1. System Welcome Notification
    items.push({
      id: "system-welcome",
      type: "system",
      title: "Welcome to Fappy!",
      description: "Discover verified creators, enjoy 1:1 video calls, and unlock exclusive VIP feeds.",
      createdAt: user?.createdAt || new Date(Date.now() - 3600 * 1000 * 24).toISOString(),
      icon: FiCheckCircle,
      iconColor: "text-emerald-500",
      iconBg: "bg-emerald-500/10",
      link: "/fan",
      linkLabel: "Explore Creators",
    });

    // 2. Subscription Notifications
    subscriptions.forEach((sub) => {
      const creatorName = sub.creator?.name || "Creator";
      items.push({
        id: `sub-${sub.id}`,
        type: "subscriptions",
        title: sub.status === "CANCELLED" ? "VIP Membership Ending" : "VIP Membership Active",
        description:
          sub.status === "CANCELLED"
            ? `Your subscription to ${creatorName} will end on ${new Date(
                sub.currentPeriodEnd
              ).toLocaleDateString()}. Access continues until then.`
            : `You're actively subscribed to ${creatorName}. Exclusive posts and videos are unlocked.`,
        createdAt: sub.createdAt || sub.startedAt,
        icon: FiStar,
        iconColor: "text-purple-600 dark:text-purple-400",
        iconBg: "bg-purple-600/10",
        creator: sub.creator,
        link: sub.creatorId ? `/creators/${sub.creatorId}` : "/fan/subscription",
        linkLabel: "View Creator",
      });
    });

    // 3. Wallet Transactions Notifications
    transactions.forEach((tx) => {
      const isPositive = tx.amount > 0;
      let title = "Wallet Activity";
      if (tx.type === "SUBSCRIPTION_EARNING") title = "Subscription Earning Received";
      else if (tx.type === "CALL_EARNING") title = "1:1 Call Earning Received";
      else if (tx.type === "GIFT_RECEIVED") title = "Livestream Gift Received";
      else if (tx.type === "TOPUP") title = "Wallet Top-up Successful";
      else if (tx.type === "PAYOUT") title = "Payout Requested";

      items.push({
        id: `tx-${tx.id}`,
        type: "wallet",
        title,
        description: `${tx.note || "Transaction completed."} (${isPositive ? "+" : ""}${tx.amount} pts)`,
        createdAt: tx.createdAt,
        icon: FiDollarSign,
        iconColor: isPositive ? "text-emerald-500" : "text-amber-500",
        iconBg: isPositive ? "bg-emerald-500/10" : "bg-amber-500/10",
        link: user?.role?.toLowerCase() === "creator" ? "/creator/wallet" : "/fan",
        linkLabel: "View Wallet",
      });
    });

    // Sort newest first
    return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [subscriptions, transactions, user]);

  const filteredNotifications = useMemo(() => {
    if (filter === "all") return notifications;
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return "";
    const sec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (sec < 60) return "Just now";
    if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
    return `${Math.floor(sec / 86400)}d ago`;
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="p-4 sm:p-5 rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <FiBell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
              Notifications
            </h2>
            <p className="text-xs text-[var(--muted-text)]">
              Stay updated with your creator subscriptions, earnings, and interactions.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
        >
          <FiCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span className="hidden sm:inline">Mark all as read</span>
          <span className="sm:hidden">Read</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] overflow-x-auto scrollbar-none">
        {[
          { key: "all", label: "All" },
          { key: "subscriptions", label: "Subscriptions" },
          { key: "wallet", label: "Wallet" },
          { key: "system", label: "System" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`flex-1 min-w-[70px] py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap text-center ${
              filter === tab.key
                ? "bg-[var(--surface-main)] text-purple-600 dark:text-purple-400 shadow-xs"
                : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications Feed */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] animate-pulse"
            />
          ))}
        </div>
      ) : filteredNotifications.length > 0 ? (
        <div className="space-y-3">
          {filteredNotifications.map((notif) => {
            const Icon = notif.icon;
            const isUnread = readAt ? new Date(notif.createdAt) > new Date(readAt) : true;

            return (
              <div
                key={notif.id}
                className={`p-4 sm:p-5 rounded-2xl border transition shadow-xs flex items-start gap-3.5 sm:gap-4 ${
                  isUnread
                    ? "border-purple-500/25 bg-purple-500/5 dark:bg-purple-950/10"
                    : "border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)]/50"
                }`}
              >
                {/* Icon / Avatar */}
                <div className="relative shrink-0">
                  {notif.creator?.avatarUrl ? (
                    <div className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-purple-500/20">
                      <img
                        src={notif.creator.avatarUrl}
                        alt={notif.creator.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-2xl ${notif.iconBg} ${notif.iconColor} flex items-center justify-center`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  )}
                  {isUnread && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-purple-600 ring-2 ring-[var(--surface-main)]" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {notif.title}
                    </h4>
                    <span className="text-2xs font-semibold text-[var(--muted-text)] whitespace-nowrap">
                      {formatTimeAgo(notif.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                    {notif.description}
                  </p>

                  {notif.link && (
                    <div className="pt-1.5">
                      <Link
                        to={notif.link}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline no-underline"
                      >
                        <span>{notif.linkLabel || "View Details"}</span>
                        <FiExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="p-10 text-center rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
            <FiBell className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            No notifications in this category
          </h3>
          <p className="text-xs text-[var(--muted-text)] max-w-sm mx-auto">
            When creators update, new subscriptions activate, or wallet activities occur, they will appear right here.
          </p>
        </div>
      )}
    </div>
  );
}
