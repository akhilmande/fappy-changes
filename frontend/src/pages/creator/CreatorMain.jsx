import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { logout } from "../../features/auth/authSlice";
import { followApi } from "../../api/client";
import { useNavigate } from "react-router-dom";

function CreatorMain() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);
  const { profile, stats } = useOutletContext();
  const { onlineCount, totalUsers, totalEarned } = stats;

  // Live follower count: seeded from the API, then kept current by the
  // follow:new socket event (useSocket writes it into the follow slice).
  const [fetchedFollowers, setFetchedFollowers] = useState(null);
  const liveFollowers = useSelector((state) => state.follow.followerCounts[user?.id]);
  const followerCount = liveFollowers ?? fetchedFollowers ?? 0;

  useEffect(() => {
    if (!token || !user?.id) return;
    followApi
      .counts(token, user.id)
      .then(({ data }) => setFetchedFollowers(data.data.followers))
      .catch(() => null);
  }, [token, user?.id]);

  const handleLogout = () => {
    dispatch(logout());
    navigate("/", { replace: true });
  };

  return (
    <main className="dashboard-content my-5 px-2">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h2 className="text-2xl font-bold">Creator Dashboard</h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Welcome {user?.name || "Creator"}! Publish premium posts, go live, and grow your fanbase.
          </p>
        </div>
      </div>

      <div className="grid-two" style={{ marginBottom: '24px' }}>
         <article className="panel" style={{ textAlign: 'center', padding: '24px' }}>
           <h3 style={{ fontSize: '2rem', margin: 0, background: 'linear-gradient(90deg, #8d5bff 0%, #d16bff 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{onlineCount}</h3>
           <p className="muted" style={{ margin: 0, fontWeight: 500 }}>Online Users</p>
         </article>
         <article className="panel" style={{ textAlign: 'center', padding: '24px' }}>
           <h3 style={{ fontSize: '2rem', margin: 0, color: '#22c55e' }}>{totalUsers}</h3>
           <p className="muted" style={{ margin: 0, fontWeight: 500 }}>Total Users</p>
         </article>
         <article className="panel" style={{ textAlign: 'center', padding: '24px' }}>
           <h3 style={{ fontSize: '2rem', margin: 0, color: '#eab308' }}>{totalEarned.toFixed(0)} pts</h3>
           <p className="muted" style={{ margin: 0, fontWeight: 500 }}>Points Earned</p>
         </article>
         <article className="panel" style={{ textAlign: 'center', padding: '24px' }}>
           <h3 style={{ fontSize: '2rem', margin: 0, color: '#8d5bff' }}>{followerCount}</h3>
           <p className="muted" style={{ margin: 0, fontWeight: 500 }}>
             <Link to="/creator/followers">Followers</Link>
           </p>
         </article>
      </div>
    </main>
  );
}

export default CreatorMain;
