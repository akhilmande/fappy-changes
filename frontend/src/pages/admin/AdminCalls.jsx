import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";

const CALL_STATUSES = [
  "INITIATED",
  "RINGING",
  "ACCEPTED",
  "REJECTED",
  "MISSED",
  "ENDED",
  "CANCELLED",
  "LIVE",
];

const statusPill = (status) => {
  const isLive = status === "LIVE";
  const isSuccess = status === "ENDED" || status === "ACCEPTED";
  const isFailed = status === "REJECTED" || status === "CANCELLED" || status === "MISSED";

  const cls = isSuccess
    ? "pill-green"
    : isLive
    ? "pill-red"
    : isFailed
    ? "pill-gray"
    : "pill-amber";

  return (
    <span className={`admin-pill ${cls}`} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      {isLive && <span className="admin-live-pulse" />}
      {status}
    </span>
  );
};

const fmtDuration = (sec) => {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
};

const CALL_TYPE_META = {
  PRIVATE_CALL: { label: "Video Call", pillCls: "pill-purple", icon: "🎥" },
  AUDIO_CALL: { label: "Audio Call", pillCls: "pill-blue", icon: "🎙️" },
  LIVESTREAM: { label: "Live Stream", pillCls: "pill-red", icon: "🔴" },
};

function UserAvatarCell({ user, roleLabel }) {
  if (!user) {
    return <span className="muted text-sm">—</span>;
  }
  const initials = user.name
    ? user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  return (
    <div className="admin-user-cell">
      <div className="admin-user-cell-avatar" title={user.name}>
        {initials}
      </div>
      <div className="admin-user-cell-info">
        <span className="admin-user-cell-name" title={user.name}>
          {user.name}
        </span>
        <span className="admin-user-cell-email" title={user.email}>
          {user.email || roleLabel || "User"}
        </span>
      </div>
    </div>
  );
}

function AdminCalls() {
  const [status, setStatus] = useState("");
  const [callType, setCallType] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedChannel, setCopiedChannel] = useState(false);

  const params = useMemo(
    () => ({
      ...(status ? { status } : {}),
      ...(callType ? { callType } : {}),
    }),
    [status, callType]
  );

  const { token, data, loading, error, page, setPage, refresh } = useAdminList(
    adminApi.listCalls,
    params
  );

  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");

  const openDetail = async (callId) => {
    setDetail({ loading: true });
    setDetailError("");
    setCopiedChannel(false);
    try {
      const res = await adminApi.callDetail(token, callId);
      setDetail(res.data?.data || null);
    } catch (err) {
      setDetail(null);
      setDetailError(err.response?.data?.message || "Failed to load call");
    }
  };

  const handleCopyChannel = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedChannel(true);
    setTimeout(() => setCopiedChannel(false), 2000);
  };

  // Filter client-side by caller/callee or channel if user types in search
  const filteredCalls = useMemo(() => {
    const list = data?.calls || [];
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (c) =>
        c.caller?.name?.toLowerCase().includes(q) ||
        c.caller?.email?.toLowerCase().includes(q) ||
        c.callee?.name?.toLowerCase().includes(q) ||
        c.callee?.email?.toLowerCase().includes(q) ||
        c.channelName?.toLowerCase().includes(q) ||
        c.id?.toLowerCase().includes(q)
    );
  }, [data?.calls, searchQuery]);

  // Mini KPI summary calculations
  const totalCallsCount = data?.total ?? 0;
  const liveCount = useMemo(() => {
    return (data?.calls || []).filter((c) => c.status === "LIVE").length;
  }, [data?.calls]);
  const videoCallsCount = useMemo(() => {
    return (data?.calls || []).filter((c) => c.callType === "PRIVATE_CALL").length;
  }, [data?.calls]);
  const totalMinutesTalked = useMemo(() => {
    const totalSec = (data?.calls || []).reduce((acc, c) => acc + (c.durationSec || 0), 0);
    return Math.round(totalSec / 60);
  }, [data?.calls]);

  const columns = [
    {
      key: "callType",
      label: "Type",
      render: (c) => {
        const meta = CALL_TYPE_META[c.callType] || {
          label: c.callType,
          pillCls: "pill-purple",
          icon: "📞",
        };
        return (
          <span className={`admin-pill ${meta.pillCls}`}>
            <span style={{ fontSize: "0.85em" }}>{meta.icon}</span>
            {meta.label}
          </span>
        );
      },
    },
    { key: "status", label: "Status", render: (c) => statusPill(c.status) },
    {
      key: "caller",
      label: "Caller (Fan)",
      render: (c) => <UserAvatarCell user={c.caller} roleLabel="Caller" />,
    },
    {
      key: "callee",
      label: "Callee (Creator)",
      render: (c) =>
        c.callee ? (
          <UserAvatarCell user={c.callee} roleLabel="Creator" />
        ) : (
          <span className="muted text-xs">Broadcast / Audience</span>
        ),
    },
    {
      key: "duration",
      label: "Duration",
      render: (c) => (
        <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
          {fmtDuration(c.durationSec)}
        </span>
      ),
    },
    {
      key: "rate",
      label: "Rate",
      render: (c) =>
        c.rateSnapshotPerMinute != null ? (
          <span style={{ color: "#b197fc", fontWeight: 600 }}>
            {c.rateSnapshotPerMinute} pts/m
          </span>
        ) : (
          <span className="muted text-xs">—</span>
        ),
    },
    {
      key: "messages",
      label: "Chat",
      render: (c) => (
        <span
          className="admin-pill pill-gray"
          title={`${c._count?.messages ?? 0} in-call chat messages`}
        >
          💬 {c._count?.messages ?? 0}
        </span>
      ),
    },
    {
      key: "startedAt",
      label: "Started",
      render: (c) => (
        <div style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem" }}>
          <span>{new Date(c.startedAt).toLocaleDateString()}</span>
          <span className="muted">{new Date(c.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (c) => (
        <button
          type="button"
          className="btn ghost-btn"
          style={{ padding: "5px 12px", fontSize: "0.8rem", borderRadius: 8 }}
          onClick={() => openDetail(c.id)}
        >
          Inspect
        </button>
      ),
    },
  ];

  return (
    <div className="admin-card">
      {/* Page Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Calls & Livestreams</h1>
          <p className="admin-page-sub">
            Real-time monitoring, billing verification, and session transcripts
          </p>
        </div>
        <button
          type="button"
          className="btn ghost-btn"
          onClick={refresh}
          disabled={loading}
          title="Refresh calls data"
          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{ animation: loading ? "spin 1s linear infinite" : "none" }}
          >
            <path d="M23 4v6h-6M1 20v-6h6" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
          <span>Refresh</span>
        </button>
      </div>

      {/* Mini KPI Strip */}
      <div className="admin-mini-kpi-grid">
        <div className="admin-mini-kpi">
          <div className="admin-mini-kpi-icon" style={{ background: "rgba(141, 91, 255, 0.15)", color: "#a78bfa" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 12 19.79 19.79 0 0 1 1.93 3.38 2 2 0 0 1 3.9 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
            </svg>
          </div>
          <div className="admin-mini-kpi-content">
            <span className="admin-mini-kpi-label">Total Calls</span>
            <span className="admin-mini-kpi-val">{totalCallsCount}</span>
          </div>
        </div>

        <div className="admin-mini-kpi">
          <div className="admin-mini-kpi-icon" style={{ background: "rgba(239, 68, 68, 0.15)", color: "#f87171" }}>
            <span className="admin-live-pulse" />
          </div>
          <div className="admin-mini-kpi-content">
            <span className="admin-mini-kpi-label">Live Active</span>
            <span className="admin-mini-kpi-val">{liveCount}</span>
          </div>
        </div>

        <div className="admin-mini-kpi">
          <div className="admin-mini-kpi-icon" style={{ background: "rgba(59, 130, 246, 0.15)", color: "#60a5fa" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="23 7 16 12 23 17 23 7"/>
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
            </svg>
          </div>
          <div className="admin-mini-kpi-content">
            <span className="admin-mini-kpi-label">Video Sessions</span>
            <span className="admin-mini-kpi-val">{videoCallsCount}</span>
          </div>
        </div>

        <div className="admin-mini-kpi">
          <div className="admin-mini-kpi-icon" style={{ background: "rgba(34, 197, 94, 0.15)", color: "#4ade80" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div className="admin-mini-kpi-content">
            <span className="admin-mini-kpi-label">Duration Talked</span>
            <span className="admin-mini-kpi-val">{totalMinutesTalked}m</span>
          </div>
        </div>
      </div>

      {detailError && (
        <p style={{ color: "var(--error-text)", marginBottom: 14, fontSize: "0.875rem" }}>
          {detailError}
        </p>
      )}

      {/* Quick Filter Chips */}
      <div className="admin-chips-row" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`admin-chip-btn ${!status && !callType ? "active" : ""}`}
          onClick={() => {
            setStatus("");
            setCallType("");
          }}
        >
          All Calls
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "LIVE" ? "active" : ""}`}
          onClick={() => {
            setStatus(status === "LIVE" ? "" : "LIVE");
          }}
        >
          <span className="admin-live-pulse" style={{ width: 6, height: 6 }} />
          Live Now
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${callType === "PRIVATE_CALL" ? "active" : ""}`}
          onClick={() => {
            setCallType(callType === "PRIVATE_CALL" ? "" : "PRIVATE_CALL");
          }}
        >
          🎥 Video Calls
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${callType === "AUDIO_CALL" ? "active" : ""}`}
          onClick={() => {
            setCallType(callType === "AUDIO_CALL" ? "" : "AUDIO_CALL");
          }}
        >
          🎙️ Audio Calls
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${callType === "LIVESTREAM" ? "active" : ""}`}
          onClick={() => {
            setCallType(callType === "LIVESTREAM" ? "" : "LIVESTREAM");
          }}
        >
          📡 Livestreams
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "ENDED" ? "active" : ""}`}
          onClick={() => {
            setStatus(status === "ENDED" ? "" : "ENDED");
          }}
        >
          ✅ Completed
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="admin-filters">
        <div className="admin-search-wrap">
          <svg
            className="admin-search-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search caller, callee, channel..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              style={{
                position: "absolute",
                right: 10,
                background: "none",
                border: "none",
                color: "var(--muted-text)",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          )}
        </div>

        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: All</option>
          {CALL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select value={callType} onChange={(e) => setCallType(e.target.value)}>
          <option value="">Type: All</option>
          <option value="PRIVATE_CALL">Video call</option>
          <option value="AUDIO_CALL">Audio call</option>
          <option value="LIVESTREAM">Livestream</option>
        </select>
      </div>

      {/* Table */}
      <AdminTable
        columns={columns}
        rows={filteredCalls}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText={
          searchQuery
            ? `No calls match query "${searchQuery}".`
            : "No calls found for these filters."
        }
      />

      {/* Call Detail / Inspector Modal */}
      {detail && (
        <div className="admin-modal-backdrop" onClick={() => setDetail(null)}>
          <div
            className="admin-modal"
            style={{
              width: "min(760px, 96vw)",
              maxHeight: "88vh",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {detail.loading ? (
              <div className="admin-modal-body" style={{ padding: 28 }}>
                <span
                  className="skeleton"
                  style={{ height: 22, width: "45%", marginBottom: 16, display: "block" }}
                />
                <span
                  className="skeleton"
                  style={{ height: 120, marginBottom: 16, display: "block" }}
                />
                <span className="skeleton" style={{ height: 80, display: "block" }} />
              </div>
            ) : (
              <>
                <div className="admin-modal-header">
                  <div className="admin-modal-icon info">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 12 19.79 19.79 0 0 1 1.93 3.38 2 2 0 0 1 3.9 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  </div>
                  <div className="admin-modal-title-group">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <h3 className="admin-modal-title" style={{ margin: 0 }}>
                        Call Inspector
                      </h3>
                      {statusPill(detail.call.status)}
                    </div>
                    <span className="muted" style={{ fontSize: "0.78rem" }}>
                      ID: {detail.call.id}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="admin-modal-close"
                    onClick={() => setDetail(null)}
                  >
                    ✕
                  </button>
                </div>

                <div className="admin-modal-body" style={{ overflowY: "auto", flex: 1 }}>
                  {/* Channel bar with copy */}
                  <div
                    style={{
                      background: "var(--surface-soft)",
                      border: "1px solid var(--border-main)",
                      borderRadius: 10,
                      padding: "10px 14px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 16,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <span className="muted" style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700 }}>
                        Agora Channel:
                      </span>
                      <code style={{ fontSize: "0.85rem", color: "#b197fc", wordBreak: "break-all" }}>
                        {detail.call.channelName || "—"}
                      </code>
                    </div>
                    <button
                      type="button"
                      className="btn ghost-btn"
                      style={{ padding: "4px 10px", fontSize: "0.75rem", shrink: 0 }}
                      onClick={() => handleCopyChannel(detail.call.channelName)}
                    >
                      {copiedChannel ? "Copied!" : "Copy"}
                    </button>
                  </div>

                  {/* Detail Grid */}
                  <div className="admin-detail-grid">
                    <DetailItem label="Call Type" value={detail.call.callType} />
                    <DetailItem label="Status" value={statusPill(detail.call.status)} />
                    <DetailItem
                      label="Caller (Fan)"
                      value={
                        detail.call.caller
                          ? `${detail.call.caller.name} (${detail.call.caller.email})`
                          : "—"
                      }
                    />
                    <DetailItem
                      label="Callee (Creator)"
                      value={
                        detail.call.callee
                          ? `${detail.call.callee.name} (${detail.call.callee.email})`
                          : "Broadcast / All Audience"
                      }
                    />
                    <DetailItem
                      label="Duration"
                      value={fmtDuration(detail.call.durationSec)}
                    />
                    <DetailItem
                      label="Billing Rate"
                      value={
                        detail.call.rateSnapshotPerMinute != null
                          ? `${detail.call.rateSnapshotPerMinute} pts/min`
                          : "Free / N/A"
                      }
                    />
                    <DetailItem
                      label="Session Initiated"
                      value={new Date(detail.call.startedAt).toLocaleString()}
                    />
                    <DetailItem
                      label="Connected At"
                      value={
                        detail.call.connectedAt
                          ? new Date(detail.call.connectedAt).toLocaleString()
                          : "—"
                      }
                    />
                    <DetailItem
                      label="Ended At"
                      value={
                        detail.call.endedAt
                          ? new Date(detail.call.endedAt).toLocaleString()
                          : "Still Active / In Progress"
                      }
                    />
                  </div>

                  {/* Charges & Wallet Ledger */}
                  <h4
                    style={{
                      margin: "22px 0 10px",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "var(--muted-text)",
                    }}
                  >
                    Wallet Transactions ({detail.transactions.length})
                  </h4>
                  {detail.transactions.length === 0 ? (
                    <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>
                      No wallet transactions recorded for this call session.
                    </p>
                  ) : (
                    <div className="admin-table-wrap" style={{ marginBottom: 16 }}>
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Type</th>
                            <th>Amount</th>
                            <th>Balance After</th>
                            <th>Timestamp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.transactions.map((t) => (
                            <tr key={t.id}>
                              <td>
                                <span className="admin-pill pill-purple">{t.type}</span>
                              </td>
                              <td
                                style={{
                                  fontWeight: 700,
                                  color: t.amount > 0 ? "#4ade80" : "#f87171",
                                }}
                              >
                                {t.amount > 0 ? `+${t.amount}` : t.amount} pts
                              </td>
                              <td>{t.balanceAfter} pts</td>
                              <td className="muted" style={{ fontSize: "0.78rem" }}>
                                {new Date(t.createdAt).toLocaleTimeString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Chat Messages */}
                  <h4
                    style={{
                      margin: "22px 0 10px",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "var(--muted-text)",
                    }}
                  >
                    In-Call Chat Logs ({detail.call.messages.length})
                  </h4>
                  {detail.call.messages.length === 0 ? (
                    <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>
                      No chat messages exchanged during this call.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {detail.call.messages.map((m) => (
                        <div key={m.id} className="admin-chat-msg">
                          <span className="admin-chat-sender">
                            {m.sender?.name || "User"}:
                          </span>
                          <span className="admin-chat-text">{m.body}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="admin-modal-footer">
                  <button
                    type="button"
                    className="btn ghost-btn"
                    onClick={() => setDetail(null)}
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ label, value }) {
  return (
    <div className="detail-item">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

export default AdminCalls;
