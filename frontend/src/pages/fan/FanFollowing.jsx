import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { followApi } from "../../api/client";
import CreatorListCard from "../../components/CreatorListCard";

// The creators this fan follows, newest follow first. The API returns them in
// the same shape as the creator list endpoints, so the existing card renders
// them unchanged (including its own Follow toggle).
//
// `followingIds` from redux is watched so unfollowing from a card here removes
// it from the list without a refetch.
function FanFollowing() {
  const token = useSelector((state) => state.auth.token);
  const followingIds = useSelector((state) => state.follow.followingIds);
  const followsLoaded = useSelector((state) => state.follow.loaded);

  const [creators, setCreators] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await followApi.following(token, { limit: 50 });
      setCreators(data.data.creators || []);
      setTotal(data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load the creators you follow.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Drop unfollowed creators from the list as soon as the toggle resolves,
  // rather than leaving a card that says "Follow" in a Following list. Until
  // the global id list has loaded we trust the server's list as-is, otherwise
  // the page would flash "you follow nobody" on every visit.
  const visible = followsLoaded
    ? creators.filter((c) => followingIds.includes(c.userId))
    : creators;

  return (
    <div className="w-full pb-10">
      <div className="my-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">Following</h2>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1">
            Creators you follow. You will be alerted when they post or start broadcasting.
          </p>
        </div>
        {total > 0 && (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
            {visible.length} Following
          </span>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-56 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] animate-pulse"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-10 text-center flex flex-col items-center justify-center">
          <p className="font-bold text-base text-[var(--text-primary)] mb-1">
            You're not following anyone yet
          </p>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-sm mb-4">
            Follow creators to keep their posts in one place and get notified when they go live.
          </p>
          <Link
            to="/fan/online"
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white transition shadow-md shadow-purple-600/20 no-underline"
          >
            Browse Creators
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {visible.map((c) => (
            <CreatorListCard key={c.userId} creator={c} />
          ))}
        </div>
      )}
    </div>
  );
}

export default FanFollowing;
