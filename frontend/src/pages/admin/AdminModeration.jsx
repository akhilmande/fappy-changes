import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";
import ConfirmModal from "./components/ConfirmModal";

const reportPill = (status) => {
  const cls = status === "OPEN" ? "pill-amber" : status === "RESOLVED" ? "pill-green" : "pill-gray";
  return <span className={`admin-pill ${cls}`}>{status}</span>;
};

function AdminModeration() {
  const [status, setStatus] = useState("OPEN");
  const params = useMemo(() => (status ? { status } : {}), [status]);
  const { token, data, loading, error, page, setPage, refresh } = useAdminList(adminApi.listReports, params);

  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleConfirm = async (reason) => {
    setBusy(true);
    setActionError("");
    try {
      if (action.type === "delete") {
        await adminApi.deleteMessage(token, action.report.targetType, action.report.targetId, reason);
        await adminApi.resolveReport(token, action.report.id, {
          status: "RESOLVED",
          resolution: `Message deleted: ${reason}`,
        });
      } else {
        await adminApi.resolveReport(token, action.report.id, {
          status: action.type === "resolve" ? "RESOLVED" : "DISMISSED",
          ...(reason ? { resolution: reason } : {}),
        });
      }
      setAction(null);
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const renderTarget = (r) => {
    if (!r.target) return <span className="muted" style={{ fontSize: "0.82rem" }}>[deleted / missing]</span>;
    if (r.targetType === "USER") {
      return `${r.target.name} (${r.target.email}) — ${r.target.status}`;
    }
    return (
      <>
        <strong>{r.target.sender?.name}:</strong>{" "}
        <span style={{ color: "var(--muted-text)" }}>{r.target.body}</span>
      </>
    );
  };

  const columns = [
    { key: "targetType", label: "Type",             render: (r) => <span className="admin-pill pill-blue">{r.targetType.replace("_", " ")}</span> },
    { key: "target",     label: "Reported content", wrap: true, render: renderTarget },
    { key: "reason",     label: "Reason",           wrap: true },
    { key: "reporter",   label: "Reporter",         render: (r) => r.reporter?.name },
    { key: "status",     label: "Status",           render: (r) => reportPill(r.status) },
    { key: "resolvedBy", label: "Handled by",       render: (r) => r.resolvedBy?.name ?? "—" },
    { key: "createdAt",  label: "Filed",            render: (r) => new Date(r.createdAt).toLocaleString() },
    {
      key: "actions",
      label: "Actions",
      render: (r) =>
        r.status !== "OPEN" ? (
          <span className="muted" style={{ fontSize: "0.82rem" }}>—</span>
        ) : (
          <div className="admin-action-row">
            {r.targetType !== "USER" && r.target && (
              <button
                type="button"
                className="btn ghost-btn"
                style={{ color: "#f87171", borderColor: "rgba(239,68,68,0.3)" }}
                onClick={() => setAction({ type: "delete", report: r })}
              >
                Delete msg
              </button>
            )}
            <button
              type="button"
              className="btn ghost-btn"
              style={{ color: "#4ade80", borderColor: "rgba(34,197,94,0.3)" }}
              onClick={() => setAction({ type: "resolve", report: r })}
            >
              Resolve
            </button>
            <button
              type="button"
              className="btn ghost-btn"
              onClick={() => setAction({ type: "dismiss", report: r })}
            >
              Dismiss
            </button>
          </div>
        ),
    },
  ];

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Moderation</h1>
          <p className="admin-page-sub">Reports filed by users — resolve, dismiss, or delete flagged content</p>
        </div>
      </div>

      <div className="admin-filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="OPEN">Open</option>
          <option value="RESOLVED">Resolved</option>
          <option value="DISMISSED">Dismissed</option>
          <option value="">All</option>
        </select>
      </div>

      <AdminTable
        columns={columns}
        rows={data?.reports || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No reports — all clear."
      />

      {action && (
        <ConfirmModal
          title={
            action.type === "delete"
              ? "Delete this message?"
              : action.type === "resolve"
                ? "Resolve this report?"
                : "Dismiss this report?"
          }
          body={
            action.type === "delete"
              ? "The message is removed permanently; its content is preserved in the audit log."
              : undefined
          }
          confirmLabel={
            action.type === "delete" ? "Delete message" : action.type === "resolve" ? "Resolve" : "Dismiss"
          }
          danger={action.type === "delete"}
          requireReason={action.type === "delete"}
          busy={busy}
          error={actionError}
          onConfirm={handleConfirm}
          onCancel={() => setAction(null)}
        />
      )}
    </div>
  );
}

export default AdminModeration;
