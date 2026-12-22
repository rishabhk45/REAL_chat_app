import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';

function Sidebar({ activeRoom, onSelectRoom }) {
  const { user, logout } = useAuth();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joiningId, setJoiningId] = useState(null);

  const fetchRooms = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/rooms');
      setRooms(data.rooms || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load rooms.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const isMember = (room) => {
    if (!user?._id || !Array.isArray(room.members)) return false;
    return room.members.some((member) => {
      const memberId = typeof member === 'string' ? member : member?._id;
      return memberId === user._id;
    });
  };

  const handleJoin = async (e, roomId) => {
    e.stopPropagation();
    setError('');
    setJoiningId(roomId);
    try {
      const { data } = await api.post(`/rooms/${roomId}/join`);
      const updatedRoom = data.room;
      setRooms((prev) =>
        prev.map((room) => (room._id === roomId ? updatedRoom : room))
      );
      onSelectRoom(updatedRoom);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to join room.');
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div>
          <h1 className="sidebar-brand">Chat App</h1>
          <p className="sidebar-user">{user?.username}</p>
        </div>
        <button type="button" className="btn-secondary btn-sm" onClick={logout}>
          Log Out
        </button>
      </div>

      <div className="sidebar-section-header">
        <h2>Rooms</h2>
      </div>

      {error && (
        <div className="sidebar-feedback sidebar-error" role="alert">
          {error}
        </div>
      )}

      <div className="room-list">
        {loading ? (
          <p className="sidebar-muted">Loading rooms...</p>
        ) : rooms.length === 0 ? (
          <p className="sidebar-muted">No rooms yet.</p>
        ) : (
          rooms.map((room) => {
            const active = activeRoom?._id === room._id;
            const joined = isMember(room);

            return (
              <div
                key={room._id}
                role="button"
                tabIndex={0}
                className={`room-item ${active ? 'active' : ''}`}
                onClick={() => joined && onSelectRoom(room)}
                onKeyDown={(e) => {
                  if (joined && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectRoom(room);
                  }
                }}
              >
                <div className="room-item-info">
                  <span className="room-item-name"># {room.name}</span>
                  {room.description && (
                    <span className="room-item-desc">{room.description}</span>
                  )}
                </div>

                {!joined && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={joiningId === room._id}
                    onClick={(e) => handleJoin(e, room._id)}
                  >
                    {joiningId === room._id ? 'Joining...' : 'Join'}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
