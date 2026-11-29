import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";

// Shared fetch-state for every paginated admin table. `fetcher` is one of the
// adminApi list functions: (token, params) => axios promise whose payload is
// { total, page, limit, totalPages, <rows under some key> }.
//
// `params` should be referentially stable per filter change (build it with
// useMemo in the page) — it's the dependency that triggers a refetch.
export default function useAdminList(fetcher, params) {
  const { token } = useSelector((state) => state.auth);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // New filters always restart from page 1.
  useEffect(() => {
    setPage(1);
  }, [params]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    fetcher(token, { ...params, page })
      .then((res) => {
        if (!cancelled) setData(res.data?.data || null);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || "Failed to load data");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, fetcher, params, page, refreshKey]);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  return { token, data, loading, error, page, setPage, refresh };
}
