import { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useOutletContext, Link } from "react-router-dom";
import {
  FiClock,
  FiCheckCircle,
  FiArrowUpRight,
  FiArrowDownLeft,
  FiRefreshCw,
  FiVideo,
  FiRadio,
  FiPhoneCall,
  FiLayers,
  FiAlertCircle,
  FiInfo,
  FiChevronLeft,
  FiChevronRight,
  FiFilter,
  FiCreditCard,
  FiActivity,
  FiGift,
} from "react-icons/fi";
import { IoWallet } from "react-icons/io5";
import { walletApi } from "../../api/client";
import { fetchWallet } from "../../features/wallet/walletSlice";
import { toastShown } from "../../features/ui/toastSlice";

const formatDateTime = (isoString) => {
  if (!isoString) return "—";
  const date = new Date(isoString);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getTxnTypeLabel = (type) => {
  switch (type) {
    case "CALL_EARNING":
      return "1:1 Call Earning";
    case "SUBSCRIPTION_EARNING":
      return "Subscription";
    case "GIFT_RECEIVED":
      return "Livestream Gift";
    case "TOPUP":
      return "Wallet Top-Up";
    case "PAYOUT":
      return "Payout Cashout";
    case "ADMIN_ADJUSTMENT":
      return "Adjustment";
    case "CALL_DEBIT":
      return "Call Charge";
    case "REFUND":
      return "Refund";
    default:
      return type ? type.replace(/_/g, " ") : "Transaction";
  }
};

function CreatorWallet() {
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);
  const reduxBalance = useSelector((state) => state.wallet.balance);

  // Outlet context from CreatorDashboard
  const outletContext = useOutletContext() || {};
  const { stats, profile } = outletContext;
  const initialTotalEarned = stats?.totalEarned || 0;
  const callHistory = stats?.callHistory || [];

  // Local component states
  const [balance, setBalance] = useState(reduxBalance || 0);
  const [transactions, setTransactions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [txnFilter, setTxnFilter] = useState("ALL"); // ALL | EARNINGS | PAYOUTS

  // Fetch wallet balance and transaction ledger
  const loadWalletData = useCallback(
    async (page = 1) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const [walletRes, txnRes] = await Promise.all([
          walletApi.get(token),
          walletApi.transactions(token, { page, limit: 15 }),
        ]);

        const freshBalance = walletRes.data?.data?.balance ?? 0;
        setBalance(freshBalance);

        const txnData = txnRes.data?.data;
        if (txnData) {
          setTransactions(txnData.transactions || []);
          setTotalCount(txnData.total || 0);
          setCurrentPage(txnData.page || 1);
          setTotalPages(txnData.totalPages || 1);
        }
      } catch (err) {
        console.error("Failed to load wallet data", err);
        setError("Could not load your transaction history. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadWalletData(currentPage);
  }, [loadWalletData, currentPage]);

  // Refresh balance in Redux as well
  const handleRefresh = () => {
    dispatch(fetchWallet());
    loadWalletData(currentPage);
    dispatch(toastShown({ type: "info", message: "Wallet updated." }));
  };

  // Derive ledger statistics from real data
  const { totalEarnedFromLedger, totalWithdrawn, callEarningsLedger, giftEarningsLedger } =
    useMemo(() => {
      let earnedSum = 0;
      let withdrawnSum = 0;
      let callSum = 0;
      let giftSum = 0;

      transactions.forEach((tx) => {
        if (tx.type === "CALL_EARNING") {
          earnedSum += tx.amount;
          callSum += tx.amount;
        } else if (tx.type === "SUBSCRIPTION_EARNING") {
          earnedSum += tx.amount;
        } else if (tx.type === "GIFT_RECEIVED") {
          earnedSum += tx.amount;
          giftSum += tx.amount;
        } else if (tx.type === "PAYOUT") {
          withdrawnSum += Math.abs(tx.amount);
        } else if (tx.type === "ADMIN_ADJUSTMENT" && tx.amount > 0) {
          earnedSum += tx.amount;
        }
      });

      return {
        totalEarnedFromLedger: earnedSum,
        totalWithdrawn: withdrawnSum,
        callEarningsLedger: callSum,
        giftEarningsLedger: giftSum,
      };
    }, [transactions]);

  // Best authoritative Total Earned:
  // Take maximum between dashboard calculated call points and ledger earnings
  const finalTotalEarned = Math.max(initialTotalEarned, totalEarnedFromLedger);
  const finalCallEarnings = Math.max(initialTotalEarned, callEarningsLedger);
  const finalGiftEarnings = giftEarningsLedger;

  // Withdrawable Balance is current positive wallet balance
  const withdrawableBalance = Math.max(0, balance);
  // In Fappy billing, earnings are settled immediately upon call finish / gift delivery (0 pending)
  const pendingBalance = 0;

  // Filter transactions for display
  const filteredTransactions = useMemo(() => {
    if (txnFilter === "EARNINGS") {
      return transactions.filter(
        (t) =>
          t.type === "CALL_EARNING" ||
          t.type === "SUBSCRIPTION_EARNING" ||
          t.type === "GIFT_RECEIVED" ||
          (t.type === "ADMIN_ADJUSTMENT" && t.amount > 0)
      );
    }
    if (txnFilter === "PAYOUTS") {
      return transactions.filter((t) => t.type === "PAYOUT");
    }
    return transactions;
  }, [transactions, txnFilter]);

  const hasAnyEarnings = finalTotalEarned > 0 || transactions.length > 0;

  return (
    <div className="w-full max-w-[1350px] mx-auto py-6 px-4 sm:px-6 space-y-7">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold tracking-wider uppercase text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full">
              Financial Overview
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Wallet & Earnings
          </h1>
          <p className="text-sm text-[var(--muted-text)] mt-1 max-w-xl leading-relaxed">
            Track your earnings, available balance, and completed transactions.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[var(--surface-soft)] border border-[var(--border-main)] text-[var(--muted-text)]">
            1 pt = ₹1.00 INR
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
            title="Refresh balance and transactions"
            aria-label="Refresh wallet data"
          >
            <FiRefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 2. Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Available Balance */}
        <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-[var(--muted-text)] mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Available Balance</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <IoWallet className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
              {balance.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-purple-600 dark:text-purple-400">pts</span>
          </div>
          <div className="mt-2 text-xs text-[var(--muted-text)] flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Ready for payout or platform usage</span>
          </div>
        </div>

        {/* Total Earned */}
        <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-[var(--muted-text)] mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Total Earned</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <FiArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-amber-500 tracking-tight">
              {finalTotalEarned.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-amber-500">pts</span>
          </div>
          <div className="mt-2 text-xs text-[var(--muted-text)] flex items-center gap-1">
            <span>Cumulative gross creator earnings</span>
          </div>
        </div>

        {/* Pending Balance */}
        <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-[var(--muted-text)] mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Pending Balance</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FiClock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
              {pendingBalance}
            </span>
            <span className="text-sm font-bold text-[var(--muted-text)]">pts</span>
          </div>
          <div className="mt-2 text-xs text-[var(--muted-text)] flex items-center gap-1">
            <FiCheckCircle className="w-3.5 h-3.5 text-emerald-500" />
            <span>Earnings settle instantly to wallet</span>
          </div>
        </div>

        {/* Withdrawn / Paid Out */}
        <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-[var(--muted-text)] mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Withdrawn</span>
            <div className="w-8 h-8 rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-400 flex items-center justify-center">
              <FiArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
              {totalWithdrawn.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-[var(--muted-text)]">pts</span>
          </div>
          <div className="mt-2 text-xs text-[var(--muted-text)] flex items-center gap-1">
            <span>Total processed settlements</span>
          </div>
        </div>
      </div>

      {/* 3. Two-Column Workspace: Revenue Breakdown + Payout & Settlement Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Revenue Sources Breakdown (7 Columns) */}
        <div className="lg:col-span-7 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">
                Earnings by Source
              </h2>
              <p className="text-xs text-[var(--muted-text)] mt-0.5">
                Breakdown of your generated creator income
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400">
              Verified Revenue
            </span>
          </div>

          <div className="space-y-3">
            {/* Source 1: 1:1 Private Calls */}
            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <FiPhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Private 1:1 Calls
                  </h4>
                  <p className="text-xs text-[var(--muted-text)]">
                    Per-minute audio & video consultation sessions
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-base font-bold text-[var(--text-primary)]">
                  {finalCallEarnings.toLocaleString()}
                </span>
                <span className="text-xs text-[var(--muted-text)] ml-1">pts</span>
                <span className="block text-2xs text-[var(--muted-text)]">
                  ≈ ₹{finalCallEarnings.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Source 2: Livestream Gifts */}
            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                  <FiGift className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Live Stream Virtual Gifts
                  </h4>
                  <p className="text-xs text-[var(--muted-text)]">
                    Tips and interactive gifts sent during broadcasts
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-base font-bold text-[var(--text-primary)]">
                  {finalGiftEarnings.toLocaleString()}
                </span>
                <span className="text-xs text-[var(--muted-text)] ml-1">pts</span>
                <span className="block text-2xs text-[var(--muted-text)]">
                  ≈ ₹{finalGiftEarnings.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Pricing snapshot info */}
            <div className="p-3.5 rounded-2xl bg-purple-500/5 border border-purple-500/15 text-xs text-[var(--muted-text)] flex items-start gap-2.5">
              <FiInfo className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--text-primary)]">Current Pricing Snapshot: </span>
                Video Call: <strong className="text-[var(--text-primary)]">{profile?.ratePerMinute ?? 0} pts/min</strong>
                {profile?.audioRatePerMinute ? (
                  <> • Audio Call: <strong className="text-[var(--text-primary)]">{profile.audioRatePerMinute} pts/min</strong></>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Payouts & Settlement Area (5 Columns) */}
        <div className="lg:col-span-5 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">
                Payouts & Settlement
              </h2>
              <p className="text-xs text-[var(--muted-text)] mt-0.5">
                Current disbursement status
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <FiCreditCard className="w-4 h-4" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--muted-text)]">Settlement Threshold:</span>
              <span className="font-bold text-[var(--text-primary)]">100 pts (₹100)</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--muted-text)]">Withdrawable Points:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {withdrawableBalance.toLocaleString()} pts
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--muted-text)]">Eligibility Status:</span>
              <span
                className={`font-semibold px-2 py-0.5 rounded-full text-2xs ${
                  withdrawableBalance >= 100
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                    : "bg-slate-500/10 text-slate-500"
                }`}
              >
                {withdrawableBalance >= 100 ? "Eligible for Settlement" : "Below 100 pts minimum"}
              </span>
            </div>
          </div>

          <div className="text-xs text-[var(--muted-text)] space-y-2 leading-relaxed">
            <p>
              Creator payouts are managed by the Fappy administrative team. Your available points are credited directly from completed client calls and livestream gifts.
            </p>
            <p className="text-2xs opacity-85">
              Settlements are processed periodically to your verified payment method. For expedited settlement requests or banking updates, contact administrator support.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Transaction History Table / Ledger */}
      <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        {/* Table Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Transaction History
            </h2>
            <p className="text-xs text-[var(--muted-text)] mt-0.5">
              Official ledger statement of credits, earnings, and payouts
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 p-1 bg-[var(--surface-soft)] rounded-xl self-start sm:self-auto overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setTxnFilter("ALL")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                txnFilter === "ALL"
                  ? "bg-[var(--surface-main)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              All ({transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setTxnFilter("EARNINGS")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                txnFilter === "EARNINGS"
                  ? "bg-[var(--surface-main)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              Earnings
            </button>
            <button
              type="button"
              onClick={() => setTxnFilter("PAYOUTS")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                txnFilter === "PAYOUTS"
                  ? "bg-[var(--surface-main)] text-purple-600 dark:text-purple-400 shadow-xs"
                  : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              Payouts
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="space-y-3 py-6 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-14 rounded-2xl bg-[var(--surface-soft)] flex items-center justify-between px-4"
              >
                <div className="w-1/3 h-4 bg-[var(--border-main)] rounded" />
                <div className="w-1/4 h-4 bg-[var(--border-main)] rounded" />
                <div className="w-16 h-4 bg-[var(--border-main)] rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="p-8 text-center rounded-2xl bg-rose-500/5 border border-rose-500/20 text-rose-600 dark:text-rose-400">
            <FiAlertCircle className="w-7 h-7 mx-auto mb-2" />
            <h4 className="text-sm font-bold">Failed to load transactions</h4>
            <p className="text-xs mt-1 mb-4 opacity-85">{error}</p>
            <button
              type="button"
              onClick={() => loadWalletData(currentPage)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 transition cursor-pointer"
            >
              <FiRefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredTransactions.length === 0 ? (
          /* Empty State */
          <div className="p-10 text-center rounded-2xl bg-[var(--surface-soft)]/50 border border-[var(--border-main)] space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto">
              <FiLayers className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Your earnings will appear here
              </h3>
              <p className="text-xs text-[var(--muted-text)] mt-1 max-w-sm mx-auto leading-relaxed">
                Start earning through your available creator features such as 1:1 calls, livestream gifts, and posts.
              </p>
            </div>

            {/* Quick action navigation buttons to existing routes */}
            <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
              <Link
                to="/creator/live"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-xs transition no-underline"
              >
                <FiRadio className="w-3.5 h-3.5" />
                <span>Go Live</span>
              </Link>
              <Link
                to="/creator/posts"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-main)] hover:bg-[var(--surface-pill)] border border-[var(--border-main)] transition no-underline"
              >
                <FiLayers className="w-3.5 h-3.5" />
                <span>Create Post</span>
              </Link>
              <Link
                to="/creator/calls"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-main)] hover:bg-[var(--surface-pill)] border border-[var(--border-main)] transition no-underline"
              >
                <FiPhoneCall className="w-3.5 h-3.5" />
                <span>Call History</span>
              </Link>
            </div>
          </div>
        ) : (
          /* Transactions Table (Responsive with horizontal scrolling) */
          <div className="overflow-x-auto -mx-5 sm:mx-0">
            <div className="inline-block min-w-full align-middle px-5 sm:px-0">
              <table className="min-w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-main)] text-[var(--muted-text)] text-2xs uppercase tracking-wider font-bold">
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Description / Source</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3 text-right">Balance After</th>
                    <th className="py-3 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)] text-[var(--text-primary)]">
                  {filteredTransactions.map((tx) => {
                    const isPositive = tx.amount > 0;
                    return (
                      <tr key={tx.id} className="hover:bg-[var(--surface-soft)]/50 transition">
                        {/* Date */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[var(--muted-text)]">
                          {formatDateTime(tx.createdAt)}
                        </td>

                        {/* Description / Note */}
                        <td className="py-3.5 px-3 font-medium max-w-xs truncate">
                          {tx.note || getTxnTypeLabel(tx.type)}
                        </td>

                        {/* Type Badge */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-2xs font-bold border ${
                              tx.type === "CALL_EARNING"
                                ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20"
                                : tx.type === "SUBSCRIPTION_EARNING"
                                ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20"
                                : tx.type === "GIFT_RECEIVED"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                : tx.type === "PAYOUT"
                                ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20"
                                : tx.type === "TOPUP"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-slate-500/10 text-slate-500 border-slate-500/20"
                            }`}
                          >
                            {getTxnTypeLabel(tx.type)}
                          </span>
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-right font-extrabold">
                          <span
                            className={
                              isPositive
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-500"
                            }
                          >
                            {isPositive ? `+${tx.amount}` : tx.amount} pts
                          </span>
                        </td>

                        {/* Balance After */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-right text-xs text-[var(--muted-text)] font-semibold">
                          {tx.balanceAfter} pts
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <FiCheckCircle className="w-3 h-3" />
                            Settled
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-main)] text-xs text-[var(--muted-text)]">
                <div>
                  Page <strong className="text-[var(--text-primary)]">{currentPage}</strong> of{" "}
                  <strong className="text-[var(--text-primary)]">{totalPages}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <FiChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-pill)] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <FiChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default CreatorWallet;
