import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

function OnlineUsers({ users = [] }) {
  const { user: currentUser } = useAuth();

  const uniqueUsers = useMemo(() => {
    const map = new Map();
    for (const u of users) {
      if (u?._id && !map.has(u._id)) {
        map.set(u._id, u);
      }
    }
    return Array.from(map.values());
  }, [users]);

  return (
    <aside className="online-panel" aria-label="Online users">
      <div className="online-panel-header">
        <h2>Online ({uniqueUsers.length})</h2>
      </div>
      <div className="online-user-list">
        {uniqueUsers.length === 0 ? (
          <p className="sidebar-muted">No one else is online.</p>
        ) : (
          uniqueUsers.map((member) => {
            const isSelf = member._id === currentUser?._id;
            return (
              <div key={member._id} className="online-user-item">
                <span className="online-dot" aria-hidden="true" />
                <span className="online-username">
                  {member.username}
                  {isSelf ? ' (you)' : ''}
                </span>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

export default OnlineUsers;
