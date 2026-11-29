import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";
import ConfirmModal from "./components/ConfirmModal";

const statusPill = (status) => {
  const cls = status === "ACTIVE" ? "pill-green" : status === "SUSPENDED" ? "pill-amber" : "pill-red";
  return <span className={`admin-pill ${cls}`}>{status}</span>;
};

function AdminUsers() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");

  const params = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
    }),
    [search, role, status]
  );

  const { token, data, loading, error, page, setPage, refresh } = useAdminList(adminApi.listUsers, params);

  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [adjustAmount, setAdjustAmount] = useState("");

  const closeAction = () => {
    setAction(null);
    setActionError("");
    setAdjustAmount("");
  };

  const handleStatusConfirm = async (reason) => {
    setBusy(true);
    setActionError("");
    try {
      await adminApi.setUserStatus(token, action.user.id, {
        status: action.nextStatus,
        ...(reason ? { reason } : {}),
      });
      closeAction();
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustConfirm = async (reason) => {
    const amount = Number(adjustAmount);
    if (!Number.isInteger(amount) || amount === 0) {
      setActionError("Enter a non-zero whole number (negative to debit).");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      await adminApi.adjustWallet(token, action.user.id, { amount, reason });
      closeAction();
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || "Adjustment failed");
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "user",
      label: "User",
      render: (u) => {
        const initials = u.name
          ? u.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
          : "U";
        return (
          <div className="admin-user-cell">
            <div className="admin-user-cell-avatar" style={{ background: u.role === "CREATOR" ? "linear-gradient(135deg, #ec4899, #8b5cf6)" : u.role === "ADMIN" ? "linear-gradient(135deg, #10b981, #059669)" : "linear-gradient(135deg, #6366f1, #3b82f6)" }}>
              {initials}
            </div>
            <div className="admin-user-cell-info">
              <span className="admin-user-cell-name">{u.name}</span>
              <span className="admin-user-cell-email">{u.email}</span>
            </div>
          </div>
        );
      },
    },
    {
      key: "role",
      label: "Role",
      render: (u) => (
        <span className={`admin-pill ${u.role === "CREATOR" ? "pill-purple" : u.role === "ADMIN" ? "pill-green" : "pill-blue"}`}>
          {u.role === "VIEWER" ? "FAN" : u.role}
        </span>
      ),
    },
    { key: "status", label: "Status", render: (u) => statusPill(u.status) },
    {
      key: "wallet",
      label: "Wallet",
      render: (u) => (
        <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
          {u.wallet?.balance ?? 0} pts
        </span>
      ),
    },
    {
      key: "createdAt",
      label: "Joined",
      render: (u) => (
        <span className="muted" style={{ fontSize: "0.82rem" }}>
          {new Date(u.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (u) =>
        u.role === "ADMIN" ? (
          <span className="muted" style={{ fontSize: "0.82rem" }}>—</span>
        ) : (
          <div className="admin-action-row">
            {u.status === "ACTIVE" ? (
              <>
                <button
                  type="button"
                  className="btn ghost-btn"
                  style={{ color: "#fbbf24", borderColor: "rgba(245,158,11,0.3)" }}
                  onClick={() => setAction({ type: "status", user: u, nextStatus: "SUSPENDED" })}
                >
                  Suspend
                </button>
                <button
                  type="button"
                  className="btn ghost-btn"
                  style={{ color: "#f87171", borderColor: "rgba(239,68,68,0.3)" }}
                  onClick={() => setAction({ type: "status", user: u, nextStatus: "BANNED" })}
                >
                  Ban
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn ghost-btn"
                style={{ color: "#4ade80", borderColor: "rgba(34,197,94,0.3)" }}
                onClick={() => setAction({ type: "status", user: u, nextStatus: "ACTIVE" })}
              >
                Reactivate
              </button>
            )}
            <button
              type="button"
              className="btn ghost-btn"
              onClick={() => setAction({ type: "adjust", user: u })}
            >
              Wallet ±
            </button>
          </div>
        ),
    },
  ];

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Users</h1>
          <p className="admin-page-sub">View, filter, and moderate platform accounts</p>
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
          className={`admin-chip-btn ${!role && !status ? "active" : ""}`}
          onClick={() => {
            setRole("");
            setStatus("");
          }}
        >
          All Users
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${role === "CREATOR" ? "active" : ""}`}
          onClick={() => setRole(role === "CREATOR" ? "" : "CREATOR")}
        >
          Creators
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${role === "VIEWER" ? "active" : ""}`}
          onClick={() => setRole(role === "VIEWER" ? "" : "VIEWER")}
        >
          Fans
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "ACTIVE" ? "active" : ""}`}
          onClick={() => setStatus(status === "ACTIVE" ? "" : "ACTIVE")}
        >
          Active
        </button>
        <button
          type="button"
          className={`admin-chip-btn ${status === "SUSPENDED" ? "active" : ""}`}
          onClick={() => setStatus(status === "SUSPENDED" ? "" : "SUSPENDED")}
        >
          Suspended
        </button>
      </div>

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
            placeholder="Search name or email…"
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
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Role: All</option>
          <option value="VIEWER">Fans</option>
          <option value="CREATOR">Creators</option>
          <option value="ADMIN">Admins</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: All</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="BANNED">Banned</option>
        </select>
      </div>

      <AdminTable
        columns={columns}
        rows={data?.users || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
      />

      {action?.type === "status" && (
        <ConfirmModal
          title={
            action.nextStatus === "ACTIVE"
              ? `Reactivate ${action.user.name}?`
              : action.nextStatus === "BANNED"
                ? `Ban ${action.user.name}?`
                : `Suspend ${action.user.name}?`
          }
          body={
            action.nextStatus === "ACTIVE"
              ? "The account will regain full access immediately."
              : "The account will be locked out of every endpoint and active session."
          }
          confirmLabel={
            action.nextStatus === "ACTIVE"
              ? "Reactivate"
              : action.nextStatus === "BANNED"
                ? "Ban user"
                : "Suspend user"
          }
          danger={action.nextStatus !== "ACTIVE"}
          requireReason={action.nextStatus !== "ACTIVE"}
          busy={busy}
          error={actionError}
          onConfirm={handleStatusConfirm}
          onCancel={closeAction}
        />
      )}

      {action?.type === "adjust" && (
        <div className="admin-modal-backdrop" onClick={closeAction}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div className="admin-modal-icon info">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <line x1="12" y1="1" x2="12" y2="23"/>
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                </svg>
              </div>
              <div className="admin-modal-title-group">
                <h3 className="admin-modal-title">Adjust wallet — {action.user.name}</h3>
              </div>
              <button type="button" className="admin-modal-close" onClick={closeAction}>✕</button>
            </div>
            <div className="admin-modal-body">
              <p>
                Current balance: <strong>{action.user.wallet?.balance ?? 0} pts</strong>.
                Positive credits, negative debits. Recorded in the ledger and audit log.
              </p>
              <label style={{ display: "block", marginTop: 14 }}>
                <span style={{ display: "block", marginBottom: 6, fontSize: "0.82rem", color: "var(--muted-text)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Amount (points)
                </span>
                <input
                  type="number"
                  step="1"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  style={{ width: "100%" }}
                />
              </label>
              <AdjustReason busy={busy} error={actionError} onConfirm={handleAdjustConfirm} onCancel={closeAction} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdjustReason({ busy, error, onConfirm, onCancel }) {
  const [reason, setReason] = useState("");
  return (
    <>
      <label style={{ display: "block", marginTop: 12 }}>
        <span style={{ display: "block", marginBottom: 6, fontSize: "0.82rem", color: "var(--muted-text)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Reason (recorded in the audit log)
        </span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={200}
          rows={2}
          style={{ width: "100%" }}
          placeholder="Describe the reason…"
        />
      </label>
      {error && <p style={{ color: "var(--error-text)", fontSize: "0.875rem", margin: "8px 0 0" }}>{error}</p>}
      <div className="admin-modal-footer" style={{ margin: "16px -20px -14px", borderRadius: "0 0 16px 16px" }}>
        <button type="button" className="btn ghost-btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={busy || reason.trim().length < 3}
          onClick={() => onConfirm(reason.trim())}
        >
          {busy ? "Working…" : "Apply adjustment"}
        </button>
      </div>
    </>
  );
}

export default AdminUsers;
