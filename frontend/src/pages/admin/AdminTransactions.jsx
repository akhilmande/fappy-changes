import { useMemo, useState } from "react";
import { adminApi } from "../../api/client";
import useAdminList from "./components/useAdminList";
import AdminTable from "./components/AdminTable";

const TXN_TYPES = ["TOPUP", "CALL_DEBIT", "CALL_EARNING", "REFUND", "ADMIN_ADJUSTMENT", "PAYOUT"];

const orderPill = (status) => {
  const cls = status === "SUCCESS" ? "pill-green" : status === "PENDING" ? "pill-amber" : "pill-red";
  return <span className={`admin-pill ${cls}`}>{status}</span>;
};

function AdminTransactions() {
  const [tab, setTab] = useState("orders");

  return (
    <div className="admin-card">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Transactions</h1>
          <p className="admin-page-sub">Gateway payment orders and wallet point ledger</p>
        </div>
      </div>

      <div className="admin-tabs">
        <button type="button" className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>
          Payment orders
        </button>
        <button type="button" className={tab === "ledger" ? "active" : ""} onClick={() => setTab("ledger")}>
          Wallet ledger
        </button>
      </div>

      {tab === "orders" ? <OrdersTab /> : <LedgerTab />}
    </div>
  );
}

function OrdersTab() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const params = useMemo(
    () => ({ ...(status ? { status } : {}), ...(search ? { search } : {}) }),
    [status, search]
  );

  const { data, loading, error, page, setPage } = useAdminList(adminApi.listOrders, params);

  const columns = [
    { key: "user",            label: "User",     render: (o) => `${o.user?.name} (${o.user?.email})` },
    { key: "points",          label: "Points",   render: (o) => `${o.points} pts` },
    { key: "amount",          label: "Amount",   render: (o) => `₹${o.amount}` },
    { key: "status",          label: "Status",   render: (o) => orderPill(o.status) },
    { key: "gateway",         label: "Gateway" },
    { key: "gatewayOrderId",  label: "Order ID" },
    { key: "createdAt",       label: "Created",  render: (o) => new Date(o.createdAt).toLocaleString() },
  ];

  return (
    <>
      <div className="admin-filters">
        <form
          onSubmit={(e) => { e.preventDefault(); setSearch(searchInput.trim()); }}
          style={{ display: "flex", gap: 8 }}
        >
          <input
            placeholder="Search name or email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="submit" className="btn ghost-btn">Search</button>
        </form>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>
      <AdminTable
        columns={columns}
        rows={data?.orders || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No payment orders found."
      />
    </>
  );
}

function LedgerTab() {
  const [type, setType] = useState("");
  const params = useMemo(() => (type ? { type } : {}), [type]);
  const { data, loading, error, page, setPage } = useAdminList(adminApi.listTransactions, params);

  const columns = [
    {
      key: "user",
      label: "User",
      render: (t) => `${t.wallet?.user?.name ?? "—"} (${t.wallet?.user?.email ?? "?"})`,
    },
    { key: "type",         label: "Type",          render: (t) => <span className="admin-pill pill-blue">{t.type}</span> },
    {
      key: "amount",
      label: "Amount",
      render: (t) => (
        <span style={{ color: t.amount > 0 ? "#4ade80" : "#f87171", fontWeight: 600 }}>
          {t.amount > 0 ? `+${t.amount}` : t.amount} pts
        </span>
      ),
    },
    { key: "balanceAfter", label: "Balance after", render: (t) => `${t.balanceAfter} pts` },
    { key: "note",         label: "Note",          wrap: true },
    { key: "createdAt",    label: "When",          render: (t) => new Date(t.createdAt).toLocaleString() },
  ];

  return (
    <>
      <div className="admin-filters">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {TXN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <AdminTable
        columns={columns}
        rows={data?.transactions || []}
        loading={loading}
        error={error}
        page={page}
        totalPages={data?.totalPages}
        total={data?.total}
        onPageChange={setPage}
        emptyText="No transactions found."
      />
    </>
  );
}

export default AdminTransactions;
