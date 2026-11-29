import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";
import ConfirmModal from "./components/ConfirmModal";

const payoutPill = (status) => {
  const cls = status === "PROCESSED" ? "pill-green" : status === "PENDING" ? "pill-amber" : "pill-red";
  return <span className={`admin-pill ${cls}`}>{status}</span>;
};

function AdminPayouts() {
  const [tab, setTab] = useState("payouts");

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Payouts</h1>
          <p className="admin-page-sub">Manage creator payout requests and earnings</p>
        </div>
      </div>

      <div className="admin-tabs">
        <button type="button" className={tab === "payouts" ? "active" : ""} onClick={() => setTab("payouts")}>
          Payout requests
        </button>
        <button type="button" className={tab === "earnings" ? "active" : ""} onClick={() => setTab("earnings")}>
          Creator earnings
        </button>
      </div>

      {tab === "payouts" ? <PayoutsTab /> : <EarningsTab onCreated={() => setTab("payouts")} />}
    </div>
  );
}

function PayoutsTab() {
  const [status, setStatus] = useState("");
  const params = useMemo(() => (status ? { status } : {}), [status]);
  const { token, data, loading, error, page, setPage, refresh } = useAdminList(adminApi.listPayouts, params);

  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleSettle = async (note) => {
    setBusy(true);
    setActionError("");
    try {
      await adminApi.settlePayout(token, action.payout.id, {
        status: action.status,
        ...(note ? { note } : {}),
      });
      setAction(null);
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || "Failed to update payout");
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "creator",
      label: "Creator",
      render: (p) => {
        const initials = p.creator?.name
          ? p.creator.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
          : "C";
        return (
          <div className="admin-user-cell">
            <div className="admin-user-cell-avatar" style={{ background: "linear-gradient(135deg, #10b981, #06b6d4)" }}>
              {initials}
            </div>
            <div className="admin-user-cell-info">
              <span className="admin-user-cell-name">{p.creator?.name}</span>
              <span className="admin-user-cell-email">{p.creator?.email}</span>
            </div>
          </div>
        );
      },
    },
    {
      key: "points",
      label: "Points",
      render: (p) => (
        <span style={{ fontWeight: 600, color: "#b197fc" }}>
          {p.points} pts
        </span>
      ),
    },
    {
      key: "amount",
      label: "Payout Amount",
      render: (p) => (
        <span style={{ fontWeight: 700, color: "#4ade80", fontSize: "0.95rem" }}>
          ₹{p.amount.toLocaleString()}
        </span>
      ),
    },
    { key: "status", label: "Status", render: (p) => payoutPill(p.status) },
    {
      key: "balance",
      label: "Creator balance",
      render: (p) => `${p.creator?.wallet?.balance ?? 0} pts`,
    },
    { key: "processedBy", label: "Handled by", render: (p) => p.processedBy?.name ?? "—" },
    { key: "note", label: "Note", wrap: true },
    { key: "createdAt", label: "Requested", render: (p) => new Date(p.createdAt).toLocaleDateString() },
    {
      key: "actions",
      label: "Actions",
      render: (p) =>
        p.status !== "PENDING" ? (
          <span className="muted" style={{ fontSize: "0.82rem" }}>—</span>
        ) : (
          <div className="admin-action-row">
            <button
              type="button"
              className="btn ghost-btn"
              style={{ color: "#4ade80", borderColor: "rgba(34,197,94,0.3)" }}
              onClick={() => setAction({ payout: p, status: "PROCESSED" })}
            >
              Mark paid
            </button>
            <button
              type="button"
              className="btn ghost-btn"
              style={{ color: "#f87171", borderColor: "rgba(239,68,68,0.3)" }}
              onClick={() => setAction({ payout: p, status: "REJECTED" })}
            >
              Reject
            </button>
          </div>
        ),
    },
  ];

  return (
    <>
      <div className="admin-chips-row" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`admin-chip-btn ${!status ? "active" : ""}`}
          onClick={() => setStatus("")}
        >
          All Payouts
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "PENDING" ? "active" : ""}`}
          onClick={() => setStatus(status === "PENDING" ? "" : "PENDING")}
        >
          🟡 Pending Settlement
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "PROCESSED" ? "active" : ""}`}
          onClick={() => setStatus(status === "PROCESSED" ? "" : "PROCESSED")}
        >
          🟢 Processed
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "REJECTED" ? "active" : ""}`}
          onClick={() => setStatus(status === "REJECTED" ? "" : "REJECTED")}
        >
          ❌ Rejected
        </button>
      </div>

      <div className="admin-filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: All</option>
          <option value="PENDING">Pending</option>
          <option value="PROCESSED">Processed</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>
      <AdminTable
        columns={columns}
        rows={data?.payouts || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No payout requests found."
      />
      {action && (
        <ConfirmModal
          title={
            action.status === "PROCESSED"
              ? `Mark ₹${action.payout.amount} as paid to ${action.payout.creator?.name}?`
              : "Reject this payout request?"
          }
          body={
            action.status === "PROCESSED"
              ? `${action.payout.points} pts will be debited from the creator's wallet. Do this AFTER the bank/UPI transfer is done.`
              : "The request will be closed without moving any points."
          }
          confirmLabel={action.status === "PROCESSED" ? "Mark paid" : "Reject"}
          danger={action.status === "REJECTED"}
          requireReason={action.status === "REJECTED"}
          reasonLabel="Note (recorded on the payout + audit log)"
          busy={busy}
          error={actionError}
          onConfirm={handleSettle}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  );
}

function EarningsTab({ onCreated }) {
  const params = useMemo(() => ({}), []);
  const { token, data, loading, error, page, setPage, refresh } = useAdminList(adminApi.creatorEarnings, params);

  const [creating, setCreating] = useState(null);
  const [points, setPoints] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleCreate = async () => {
    const pts = Number(points);
    if (!Number.isInteger(pts) || pts <= 0) {
      setActionError("Enter a positive whole number of points.");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      await adminApi.createPayout(token, { creatorUserId: creating.userId, points: pts });
      setCreating(null);
      setPoints("");
      refresh();
      onCreated();
    } catch (err) {
      setActionError(err.response?.data?.message || "Failed to create payout");
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: "name",    label: "Creator", render: (c) => c.user?.name },
    { key: "email",   label: "Email",   render: (c) => c.user?.email },
    { key: "points",  label: "Balance", render: (c) => `${c.points} pts` },
    { key: "amount",  label: "Worth",   render: (c) => `₹${c.amount}` },
    {
      key: "actions",
      label: "",
      render: (c) => (
        <button
          type="button"
          className="btn ghost-btn"
          disabled={c.points <= 0}
          onClick={() => { setCreating(c); setPoints(String(c.points)); }}
        >
          Create payout
        </button>
      ),
    },
  ];

  return (
    <>
      {data?.currencyPerPoint != null && (
        <p className="muted" style={{ marginBottom: 14, fontSize: "0.875rem" }}>1 point = ₹{data.currencyPerPoint}</p>
      )}
      <AdminTable
        columns={columns}
        rows={data?.creators || []}
        rowKey="userId"
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No creator earnings data."
      />

      {creating && (
        <div className="admin-modal-backdrop" onClick={() => setCreating(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div className="admin-modal-icon info">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <line x1="12" y1="1" x2="12" y2="23"/>
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                </svg>
              </div>
              <div className="admin-modal-title-group">
                <h3 className="admin-modal-title">Create payout — {creating.user?.name}</h3>
              </div>
              <button type="button" className="admin-modal-close" onClick={() => setCreating(null)}>✕</button>
            </div>
            <div className="admin-modal-body">
              <p>Balance: <strong>{creating.points} pts</strong> (₹{creating.amount})</p>
              <label style={{ display: "block", marginTop: 14 }}>
                <span style={{ display: "block", marginBottom: 6, fontSize: "0.82rem", color: "var(--muted-text)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Points to pay out
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  style={{ width: "100%" }}
                />
              </label>
              {actionError && (
                <p style={{ color: "var(--error-text)", fontSize: "0.875rem", margin: "10px 0 0" }}>{actionError}</p>
              )}
            </div>
            <div className="admin-modal-footer">
              <button type="button" className="btn ghost-btn" onClick={() => setCreating(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn primary" onClick={handleCreate} disabled={busy}>
                {busy ? "Creating…" : "Create payout"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default AdminPayouts;
