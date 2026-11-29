import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { followApi } from "../../api/client";

// A creator's own follower list, newest first. The endpoint is restricted to
// the creator themselves (and admins) server-side — a follower list is a list
// of real people, not a public directory.
function CreatorFollowers() {
  const token = useSelector((state) => state.auth.token);
  const [followers, setFollowers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await followApi.myFollowers(token, { page, limit: 20 });
      setFollowers(data.data.followers || []);
      setTotal(data.data.total || 0);
      setTotalPages(data.data.totalPages || 1);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load your followers.");
    } finally {
      setLoading(false);
    }
  }, [token, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="my-6 px-2">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-2xl font-bold">Followers</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            People who follow you see your posts in their Following feed.
          </p>
        </div>
        <span className="text-2xl font-bold">{total}</span>
      </div>

      {error && <p className="error-text">{error}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : followers.length === 0 ? (
        <div className="card" style={{ padding: "1.5rem", textAlign: "center" }}>
          <p style={{ fontWeight: 600, marginBottom: 6 }}>No followers yet</p>
          <p className="muted">Post regularly and go live — followers show up here.</p>
        </div>
      ) : (
        <>
          <div className="stack" style={{ gap: "0.5rem" }}>
            {followers.map((f) => (
              <div
                key={f.userId}
                className="card flex items-center gap-3"
                style={{ padding: "0.75rem 1rem" }}
              >
                <img
                  src={
                    f.avatarUrl ||
                    `https://ui-avatars.com/api/?name=${f.name || "U"}&background=random`
                  }
                  alt=""
                  style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }}
                  onError={(e) => {
                    e.target.src = `https://ui-avatars.com/api/?name=${f.name || "U"}&background=random`;
                  }}
                />
                <div>
                  <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{f.name}</div>
                  <div className="muted" style={{ fontSize: "0.8rem" }}>
                    {f.country ? `${f.country} · ` : ""}
                    following since {new Date(f.followedAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-3 justify-center" style={{ marginTop: "1rem" }}>
              <button
                type="button"
                className="btn ghost-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className="muted">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn ghost-btn"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default CreatorFollowers;
