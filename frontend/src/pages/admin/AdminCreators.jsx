import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";

const approvalPill = (status) => {
  const cls = status === "APPROVED" ? "pill-green" : status === "PENDING" ? "pill-amber" : "pill-red";
  return <span className={`admin-pill ${cls}`}>{status}</span>;
};

function AdminCreators() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");

  const params = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...(approvalStatus ? { approvalStatus } : {}),
    }),
    [search, approvalStatus]
  );

  const { token, data, loading, error, page, setPage, refresh } = useAdminList(
    adminApi.listCreators,
    params
  );

  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const patchCreator = async (creatorProfileId, payload) => {
    setBusyId(creatorProfileId);
    setActionError("");
    try {
      await adminApi.updateCreator(token, creatorProfileId, payload);
      setEditing(null);
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    {
      key: "creator",
      label: "Creator",
      render: (c) => {
        const initials = c.user?.name
          ? c.user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
          : "C";
        return (
          <div className="admin-user-cell">
            <div className="admin-user-cell-avatar" style={{ background: "linear-gradient(135deg, #ec4899, #8b5cf6)" }}>
              {initials}
            </div>
            <div className="admin-user-cell-info">
              <span className="admin-user-cell-name">{c.user?.name}</span>
              <span className="admin-user-cell-email">{c.user?.email}</span>
            </div>
          </div>
        );
      },
    },
    { key: "approvalStatus", label: "Approval", render: (c) => approvalPill(c.approvalStatus) },
    {
      key: "isFeatured",
      label: "Featured",
      render: (c) => c.isFeatured
        ? <span className="admin-pill pill-purple">FEATURED</span>
        : <span className="muted" style={{ fontSize: "0.82rem" }}>—</span>,
    },
    {
      key: "ratePerMinute",
      label: "Video Rate",
      render: (c) => (
        <span style={{ fontWeight: 600, color: "#b197fc" }}>
          {c.ratePerMinute} pts/m
        </span>
      ),
    },
    {
      key: "audioRatePerMinute",
      label: "Audio Rate",
      render: (c) => (
        <span style={{ fontWeight: 600, color: "#60a5fa" }}>
          {c.audioRatePerMinute} pts/m
        </span>
      ),
    },
    {
      key: "wallet",
      label: "Earnings",
      render: (c) => (
        <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
          {c.user?.wallet?.balance ?? 0} pts
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (c) => (
        <div className="admin-action-row">
          {c.approvalStatus !== "APPROVED" && (
            <button
              type="button"
              className="btn ghost-btn"
              style={{ color: "#4ade80", borderColor: "rgba(34,197,94,0.3)" }}
              disabled={busyId === c.id}
              onClick={() => patchCreator(c.id, { approvalStatus: "APPROVED" })}
            >
              Approve
            </button>
          )}
          {c.approvalStatus !== "REJECTED" && (
            <button
              type="button"
              className="btn ghost-btn"
              style={{ color: "#f87171", borderColor: "rgba(239,68,68,0.3)" }}
              disabled={busyId === c.id}
              onClick={() => patchCreator(c.id, { approvalStatus: "REJECTED", reason: "Rejected from admin panel" })}
            >
              Reject
            </button>
          )}
          <button
            type="button"
            className="btn ghost-btn"
            disabled={busyId === c.id}
            onClick={() => patchCreator(c.id, { isFeatured: !c.isFeatured })}
          >
            {c.isFeatured ? "Unfeature" : "Feature"}
          </button>
          <button type="button" className="btn ghost-btn" onClick={() => setEditing(c)}>
            Rates
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Creators Management</h1>
          <p className="admin-page-sub">Approve applications, manage rates, and configure featured creators</p>
        </div>
        <button
          type="button"
          className="btn ghost-btn"
          onClick={refresh}
          disabled={loading}
          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M23 4v6h-6M1 20v-6h6" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
          <span>Refresh</span>
        </button>
      </div>

      {/* Quick Filter Chips */}
      <div className="admin-chips-row" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`admin-chip-btn ${!approvalStatus ? "active" : ""}`}
          onClick={() => setApprovalStatus("")}
        >
          All Creators
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${approvalStatus === "PENDING" ? "active" : ""}`}
          onClick={() => setApprovalStatus(approvalStatus === "PENDING" ? "" : "PENDING")}
        >
          🟡 Pending Approval
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${approvalStatus === "APPROVED" ? "active" : ""}`}
          onClick={() => setApprovalStatus(approvalStatus === "APPROVED" ? "" : "APPROVED")}
        >
          🟢 Approved
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${approvalStatus === "REJECTED" ? "active" : ""}`}
          onClick={() => setApprovalStatus(approvalStatus === "REJECTED" ? "" : "REJECTED")}
        >
          ❌ Rejected
        </button>
      </div>

      {actionError && (
        <p style={{ color: "var(--error-text)", marginBottom: 14, fontSize: "0.875rem" }}>{actionError}</p>
      )}

      <div className="admin-filters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
          }}
          className="admin-search-wrap"
        >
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
            placeholder="Search creator name or email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
              }}
              style={{
                position: "absolute",
                right: 65,
                background: "none",
                border: "none",
                color: "var(--muted-text)",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          )}
          <button
            type="submit"
            className="btn ghost-btn"
            style={{
              position: "absolute",
              right: 6,
              padding: "4px 10px",
              fontSize: "0.78rem",
            }}
          >
            Search
          </button>
        </form>
        <select value={approvalStatus} onChange={(e) => setApprovalStatus(e.target.value)}>
          <option value="">Approval: All</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <AdminTable
        columns={columns}
        rows={data?.creators || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No creators found."
      />

      {editing && (
        <RatesModal
          creator={editing}
          busy={busyId === editing.id}
          error={actionError}
          onSave={(rates) => patchCreator(editing.id, rates)}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function RatesModal({ creator, busy, error, onSave, onCancel }) {
  const [rates, setRates] = useState({
    ratePerMinute: creator.ratePerMinute,
    audioRatePerMinute: creator.audioRatePerMinute,
    streamRatePerMinute: creator.streamRatePerMinute,
    chatRatePerMinute: creator.chatRatePerMinute,
  });

  const fields = [
    ["ratePerMinute",       "Video call (pts/min)"],
    ["audioRatePerMinute",  "Audio call (pts/min)"],
    ["streamRatePerMinute", "Livestream (pts/min)"],
    ["chatRatePerMinute",   "Chat (pts/min)"],
  ];

  return (
    <div className="admin-modal-backdrop" onClick={onCancel}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-header">
          <div className="admin-modal-icon info">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <div className="admin-modal-title-group">
            <h3 className="admin-modal-title">Edit rates — {creator.user?.name}</h3>
          </div>
          <button type="button" className="admin-modal-close" onClick={onCancel}>✕</button>
        </div>

        <div className="admin-modal-body">
          {fields.map(([key, label]) => (
            <label key={key} style={{ display: "block", marginTop: 12 }}>
              <span style={{ display: "block", marginBottom: 6, fontSize: "0.82rem", color: "var(--muted-text)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {label}
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={rates[key]}
                onChange={(e) => setRates((prev) => ({ ...prev, [key]: e.target.value }))}
                style={{ width: "100%" }}
              />
            </label>
          ))}
          {error && <p style={{ color: "var(--error-text)", fontSize: "0.875rem", margin: "10px 0 0" }}>{error}</p>}
        </div>

        <div className="admin-modal-footer">
          <button type="button" className="btn ghost-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() =>
              onSave(Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, Number(v)])))
            }
          >
            {busy ? "Saving…" : "Save rates"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminCreators;
