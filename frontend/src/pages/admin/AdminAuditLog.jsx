import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";

const fmtJson = (obj) => (obj ? JSON.stringify(obj, null, 0) : "—");

function AdminAuditLog() {
  const [targetType, setTargetType] = useState("");

  const params = useMemo(() => (targetType ? { targetType } : {}), [targetType]);
  const { data, loading, error, page, setPage } = useAdminList(adminApi.listAuditLogs, params);

  const columns = [
    { key: "createdAt",  label: "When",      render: (l) => new Date(l.createdAt).toLocaleString() },
    { key: "admin",      label: "Admin",     render: (l) => l.admin?.name },
    { key: "action",     label: "Action",    render: (l) => <span className="admin-pill pill-purple">{l.action}</span> },
    { key: "targetType", label: "Target",    render: (l) => <span className="admin-pill pill-blue">{l.targetType}</span> },
    { key: "targetId",   label: "Target ID", render: (l) => l.targetId ?? "—" },
    {
      key: "before",
      label: "Before",
      wrap: true,
      render: (l) => (
        <code style={{ fontSize: "0.72rem", color: "var(--muted-text)", fontFamily: "monospace" }}>
          {fmtJson(l.before)}
        </code>
      ),
    },
    {
      key: "after",
      label: "After",
      wrap: true,
      render: (l) => (
        <code style={{ fontSize: "0.72rem", color: "var(--muted-text)", fontFamily: "monospace" }}>
          {fmtJson(l.after)}
        </code>
      ),
    },
    { key: "reason",     label: "Reason",    wrap: true, render: (l) => l.reason ?? "—" },
  ];

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Audit Log</h1>
          <p className="admin-page-sub">Append-only record of every mutating admin action</p>
        </div>
      </div>

      <div className="admin-filters">
        <select value={targetType} onChange={(e) => setTargetType(e.target.value)}>
          <option value="">All targets</option>
          <option value="USER">Users</option>
          <option value="CREATOR">Creators</option>
          <option value="WALLET">Wallets</option>
          <option value="PAYOUT">Payouts</option>
          <option value="REPORT">Reports</option>
          <option value="CALL_MESSAGE">Call messages</option>
          <option value="DIRECT_MESSAGE">Direct messages</option>
        </select>
      </div>

      <AdminTable
        columns={columns}
        rows={data?.logs || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No admin actions recorded yet."
      />
    </div>
  );
}

export default AdminAuditLog;
