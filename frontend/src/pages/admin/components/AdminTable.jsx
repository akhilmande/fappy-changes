const SKELETON_ROWS = 8;

function AdminTable({
  columns,
  rows,
  rowKey = "id",
  loading,
  error,
  page,
  totalPages,
  total,
  onPageChange,
  emptyText = "Nothing here yet.",
}) {
  const totalP = Math.max(totalPages ?? 1, 1);

  return (
    <>
      {error && (
        <p style={{ color: "var(--error-text)", margin: "0 0 12px", fontSize: "0.875rem" }}>{error}</p>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: SKELETON_ROWS }).map((_, i) => (
                <tr key={i}>
                  {columns.map((col, j) => (
                    <td key={col.key}>
                      <span
                        className="skeleton"
                        style={{ width: `${45 + ((i * 7 + j * 13) % 42)}%`, display: "block" }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ padding: 0, border: "none" }}>
                  <div className="admin-empty">
                    <div className="admin-empty-icon">
                      <svg viewBox="0 0 24 24">
                        <rect x="3" y="3" width="18" height="18" rx="2"/>
                        <path d="M9 9h6M9 12h6M9 15h4"/>
                      </svg>
                    </div>
                    <span className="admin-empty-text">{emptyText}</span>
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row[rowKey]}>
                  {columns.map((col) => (
                    <td key={col.key} className={col.wrap ? "wrap" : undefined}>
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-pagination">
        <span className="admin-pagination-info">
          {(total ?? 0).toLocaleString()} total &middot; page {page} of {totalP}
        </span>
        <div className="admin-pagination-btns">
          <button
            type="button"
            className="admin-page-btn"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
          >
            ← Prev
          </button>
          <button
            type="button"
            className="admin-page-btn"
            disabled={page >= totalP || loading}
            onClick={() => onPageChange(page + 1)}
          >
            Next →
          </button>
        </div>
      </div>
    </>
  );
}

export default AdminTable;
