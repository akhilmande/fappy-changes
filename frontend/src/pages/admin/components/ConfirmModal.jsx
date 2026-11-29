import { useState } from "react";

const WarnIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const DangerIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <polyline points="3 6 5 6 21 6"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
    <path d="M10 11v6M14 11v6"/>
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
  </svg>
);

function ConfirmModal({
  title,
  body,
  confirmLabel = "Confirm",
  danger = false,
  requireReason = false,
  reasonLabel = "Reason (recorded in the audit log)",
  busy = false,
  error = "",
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState("");
  const canConfirm = !busy && (!requireReason || reason.trim().length >= 3);

  return (
    <div className="admin-modal-backdrop" onClick={onCancel}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-header">
          <div className={`admin-modal-icon ${danger ? "danger" : "warning"}`}>
            {danger ? <DangerIcon /> : <WarnIcon />}
          </div>
          <div className="admin-modal-title-group">
            <h3 className="admin-modal-title">{title}</h3>
          </div>
          <button type="button" className="admin-modal-close" onClick={onCancel} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="admin-modal-body">
          {body && <p>{body}</p>}

          {requireReason && (
            <label style={{ display: "block", marginTop: body ? 14 : 0 }}>
              <span style={{
                display: "block",
                marginBottom: 6,
                fontSize: "0.82rem",
                color: "var(--muted-text)",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}>
                {reasonLabel}
              </span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="Describe the reason…"
                style={{ width: "100%" }}
              />
            </label>
          )}

          {error && (
            <p style={{ color: "var(--error-text)", margin: "10px 0 0", fontSize: "0.875rem" }}>
              {error}
            </p>
          )}
        </div>

        <div className="admin-modal-footer">
          <button type="button" className="btn ghost-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            style={danger ? { background: "#dc2626", backgroundImage: "none" } : undefined}
            disabled={!canConfirm}
            onClick={() => onConfirm(reason.trim() || undefined)}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
