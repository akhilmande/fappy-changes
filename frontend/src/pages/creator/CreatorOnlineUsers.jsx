import { useOutletContext, Link } from "react-router-dom";

function CreatorOnlineUsers() {
  const { stats } = useOutletContext();
  const { onlineCount, onlineCreatorsList } = stats;

  return (
    <main className="dashboard-content my-5">
      <h2 className="text-2xl font-bold">Online Users ({onlineCount})</h2>
      <p className="muted" style={{ marginBottom: '24px' }}>
        See who else is currently online and broadcasting.
      </p>
      
      <div className="grid-two">
        {onlineCreatorsList?.length > 0 ? onlineCreatorsList.map(c => (
          <Link to={`/creators/${c.userId}`} key={c.userId} style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', background: 'var(--surface-soft)', borderRadius: '12px', border: '1px solid var(--border-main)', textDecoration: 'none', color: 'inherit', transition: 'border-color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--link-text)'} onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-main)'}>
            <img src={c.profilePicture || "https://api.dicebear.com/7.x/avataaars/svg"} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--surface-pill)' }} />
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: '1rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{c.user?.name || "Creator"}</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', marginTop: '4px' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a' }}></span>
                <span className="muted">Online right now</span>
              </div>
            </div>
          </Link>
        )) : (
          <p className="muted">No creators are currently online.</p>
        )}
      </div>
    </main>
  );
}

export default CreatorOnlineUsers;
