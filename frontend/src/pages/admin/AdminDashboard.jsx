import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { adminApi } from "../../api/client";
import MiniChart from "./components/MiniChart";

const fmtDay = (day) => {
  const d = new Date(day);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

const ICONS = {
  users: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  revenue: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  calls: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 12 19.79 19.79 0 0 1 1.93 3.38 2 2 0 0 1 3.9 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  ),
  points: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="10" />
      <polyline points="16 8 12 12 8 12" />
      <line x1="12" y1="12" x2="12" y2="16" />
    </svg>
  ),
  reports: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
  payouts: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  ),
  approvals: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  suspended: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="10" />
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </svg>
  ),
};

const STAT_CONFIG = [
  {
    key: "users",
    label: "Total users",
    icon: "users",
    accent: "#57beff",
    link: "/admin/users",
    fmt: (t) => t.users,
    sub: (t) => `${t.creators} creators · ${t.viewers} fans`,
  },
  {
    key: "revenue",
    label: "Revenue",
    icon: "revenue",
    accent: "#4ade80",
    link: "/admin/transactions",
    fmt: (t) => `₹${t.revenue.toLocaleString()}`,
    sub: (t) => `${t.successfulOrders} orders completed`,
  },
  {
    key: "calls",
    label: "Total calls",
    icon: "calls",
    accent: "#a78bfa",
    link: "/admin/calls",
    fmt: (t) => t.calls,
    sub: (t) => `${t.callsByStatus?.ENDED ?? 0} completed · ${t.callsByStatus?.LIVE ?? 0} live`,
  },
  {
    key: "points",
    label: "Points circulating",
    icon: "points",
    accent: "#fbbf24",
    link: "/admin/transactions",
    fmt: (t) => t.pointsInCirculation?.toLocaleString(),
    sub: (t) => `${t.pointsToppedUp?.toLocaleString()} topped up`,
  },
  {
    key: "reports",
    label: "Open reports",
    icon: "reports",
    accent: "#f87171",
    link: "/admin/moderation",
    fmt: (t) => t.openReports,
    sub: () => "Pending moderation",
  },
  {
    key: "payouts",
    label: "Pending payouts",
    icon: "payouts",
    accent: "#fb923c",
    link: "/admin/payouts",
    fmt: (t) => t.pendingPayouts,
    sub: () => "Awaiting settlement",
  },
  {
    key: "approvals",
    label: "Pending approvals",
    icon: "approvals",
    accent: "#fbbf24",
    link: "/admin/creators",
    fmt: (t) => t.pendingCreatorApprovals,
    sub: () => "Creator applications",
  },
  {
    key: "suspended",
    label: "Suspended / banned",
    icon: "suspended",
    accent: "#f87171",
    link: "/admin/users",
    fmt: (t) => t.suspendedOrBanned,
    sub: () => "Account restrictions",
  },
];

function StatCard({ label, value, sub, icon, accent, link }) {
  const iconBg = `${accent}1e`;
  const content = (
    <div
      className="admin-stat-card"
      style={{
        "--stat-accent": accent,
        textDecoration: "none",
        cursor: link ? "pointer" : "default",
      }}
    >
      <div className="admin-stat-header">
        <div className="admin-stat-icon" style={{ background: iconBg }}>
          {ICONS[icon]}
        </div>
        {link && (
          <span style={{ fontSize: "0.75rem", color: "var(--muted-text)" }}>
            ↗
          </span>
        )}
      </div>
      <div className="admin-stat-label">{label}</div>
      <div className="admin-stat-value">{value}</div>
      {sub && <div className="admin-stat-sub">{sub}</div>}
    </div>
  );

  return link ? (
    <Link to={link} style={{ textDecoration: "none", display: "block" }}>
      {content}
    </Link>
  ) : (
    content
  );
}

function SkeletonCard({ accent }) {
  const iconBg = `${accent}1e`;
  return (
    <div className="admin-stat-card" style={{ "--stat-accent": accent }}>
      <div className="admin-stat-header">
        <div className="admin-stat-icon" style={{ background: iconBg }} />
      </div>
      <span className="skeleton" style={{ width: "55%", marginTop: 4 }} />
      <span className="skeleton" style={{ width: "45%", height: 28, marginTop: 4 }} />
      <span className="skeleton" style={{ width: "70%" }} />
    </div>
  );
}

function AdminDashboard() {
  const { token } = useSelector((state) => state.auth);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    adminApi
      .metrics(token)
      .then((res) => {
        if (!cancelled) setMetrics(res.data?.data || null);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err.response?.data?.message || "Failed to load metrics");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error) {
    return (
      <div className="admin-card">
        <div className="admin-page-header">
          <div>
            <h1 className="admin-page-title">Dashboard</h1>
            <p className="admin-page-sub">Platform overview — last 30 days</p>
          </div>
        </div>
        <p style={{ color: "var(--error-text)" }}>{error}</p>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="admin-card">
        <div className="admin-page-header">
          <div>
            <h1 className="admin-page-title">Dashboard</h1>
            <p className="admin-page-sub">Platform overview — last 30 days</p>
          </div>
        </div>
        <div className="admin-stats-grid">
          {STAT_CONFIG.map((c) => (
            <SkeletonCard key={c.key} accent={c.accent} />
          ))}
        </div>
        <div className="admin-chart-card">
          <span
            className="skeleton"
            style={{ width: "30%", height: 18, marginBottom: 16, display: "block" }}
          />
          <span className="skeleton" style={{ height: 140, display: "block" }} />
        </div>
      </div>
    );
  }

  const { totals, series } = metrics;
  const signups = (series.signups || []).map((r) => ({
    label: fmtDay(r.day),
    value: r.count,
  }));
  const revenue = (series.revenue || []).map((r) => ({
    label: fmtDay(r.day),
    value: r.revenue,
  }));
  const calls = (series.calls || []).map((r) => ({
    label: fmtDay(r.day),
    value: r.count,
  }));

  return (
    <div className="admin-card">
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Platform Overview</h1>
          <p className="admin-page-sub">System metrics, real-time activity & performance</p>
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 14px",
            borderRadius: 999,
            border: "1px solid rgba(74, 222, 128, 0.3)",
            background: "rgba(74, 222, 128, 0.08)",
            fontSize: "0.78rem",
            color: "#4ade80",
            fontWeight: 600,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#4ade80",
              boxShadow: "0 0 8px rgba(74, 222, 128, 0.8)",
            }}
          />
          All Services Operational
        </div>
      </div>

      {/* Quick Action Navigation Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 20,
          padding: "12px 16px",
          background: "var(--surface-soft)",
          borderRadius: 12,
          border: "1px solid var(--border-main)",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--muted-text)", textTransform: "uppercase" }}>
          Quick Action Shortcuts:
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Link
            to="/admin/creators"
            className="admin-chip-btn"
            style={{ textDecoration: "none" }}
          >
            Review Creators
            {totals.pendingCreatorApprovals > 0 && (
              <span className="admin-pill pill-amber" style={{ padding: "1px 6px", fontSize: "0.68rem" }}>
                {totals.pendingCreatorApprovals}
              </span>
            )}
          </Link>
          <Link
            to="/admin/payouts"
            className="admin-chip-btn"
            style={{ textDecoration: "none" }}
          >
            Settle Payouts
            {totals.pendingPayouts > 0 && (
              <span className="admin-pill pill-amber" style={{ padding: "1px 6px", fontSize: "0.68rem" }}>
                {totals.pendingPayouts}
              </span>
            )}
          </Link>
          <Link
            to="/admin/moderation"
            className="admin-chip-btn"
            style={{ textDecoration: "none" }}
          >
            Moderation Queue
            {totals.openReports > 0 && (
              <span className="admin-pill pill-red" style={{ padding: "1px 6px", fontSize: "0.68rem" }}>
                {totals.openReports}
              </span>
            )}
          </Link>
          <Link
            to="/admin/calls"
            className="admin-chip-btn"
            style={{ textDecoration: "none" }}
          >
            Live Calls Monitor
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="admin-stats-grid">
        {STAT_CONFIG.map((c) => (
          <StatCard
            key={c.key}
            label={c.label}
            value={c.fmt(totals)}
            sub={c.sub(totals)}
            icon={c.icon}
            accent={c.accent}
            link={c.link}
          />
        ))}
      </div>

      {/* Analytics Charts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <div className="admin-chart-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h3 style={{ margin: 0 }}>Revenue (₹ / day)</h3>
            <span style={{ fontSize: "0.75rem", color: "var(--muted-text)" }}>Last 30 Days</span>
          </div>
          <MiniChart data={revenue} type="bar" color="#4ade80" valuePrefix="₹" />
        </div>

        <div className="admin-chart-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h3 style={{ margin: 0 }}>New Signups</h3>
            <span style={{ fontSize: "0.75rem", color: "var(--muted-text)" }}>Last 30 Days</span>
          </div>
          <MiniChart data={signups} type="line" color="#57beff" />
        </div>

        <div className="admin-chart-card" style={{ gridColumn: "1 / -1" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h3 style={{ margin: 0 }}>Call & Stream Sessions per Day</h3>
            <span style={{ fontSize: "0.75rem", color: "var(--muted-text)" }}>Last 30 Days</span>
          </div>
          <MiniChart data={calls} type="line" color="#a78bfa" />
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
