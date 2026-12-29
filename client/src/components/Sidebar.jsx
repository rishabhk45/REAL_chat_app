import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import Avatar from './Avatar.jsx';
import ProfileModal from './ProfileModal.jsx';

function Sidebar({
  activeRoom,
  onSelectRoom,
  unreadCounts = {},
  searchInputRef,
  onOpenShortcuts,
}) {
  const { user, logout } = useAuth();
  const { socket } = useSocket();
  const { isDark, toggleTheme } = useTheme();

  const [rooms, setRooms] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const localSearchRef = useRef(null);
  const inputRef = searchInputRef || localSearchRef;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [joiningId, setJoiningId] = useState(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomDescription, setRoomDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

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

  useEffect(() => {
    if (!socket) return;

    const handleRoomCreated = (payload) => {
      const created = payload?.room;
      if (!created?._id) return;
      setRooms((prev) =>
        prev.some((r) => r._id === created._id) ? prev : [created, ...prev]
      );
    };

    const handleRoomUpdated = (payload) => {
      const updated = payload?.room;
      if (!updated?._id) return;
      setRooms((prev) =>
        prev.map((r) => (r._id === updated._id ? updated : r))
      );
    };

    const handleRoomDeleted = (payload) => {
      if (!payload?.roomId) return;
      setRooms((prev) => prev.filter((r) => r._id !== payload.roomId));
    };

    socket.on('roomCreated', handleRoomCreated);
    socket.on('roomUpdated', handleRoomUpdated);
    socket.on('roomDeleted', handleRoomDeleted);

    return () => {
      socket.off('roomCreated', handleRoomCreated);
      socket.off('roomUpdated', handleRoomUpdated);
      socket.off('roomDeleted', handleRoomDeleted);
    };
  }, [socket]);

  const filteredRooms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return rooms;
    return rooms.filter(
      (room) =>
        room.name.toLowerCase().includes(query) ||
        (room.description || '').toLowerCase().includes(query)
    );
  }, [rooms, searchQuery]);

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
    setSuccess('');
    setJoiningId(roomId);
    try {
      const { data } = await api.post(`/rooms/${roomId}/join`);
      const updatedRoom = data.room;
      setRooms((prev) =>
        prev.map((room) => (room._id === roomId ? updatedRoom : room))
      );
      toast.success(`Joined #${updatedRoom.name}`);
      onSelectRoom(updatedRoom);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to join room.';
      setError(message);
      toast.error(message);
    } finally {
      setJoiningId(null);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const trimmedName = roomName.trim();
    if (!trimmedName) {
      setError('Room name is required.');
      return;
    }

    setCreating(true);
    try {
      const { data } = await api.post('/rooms', {
        name: trimmedName,
        description: roomDescription.trim(),
      });
      await fetchRooms();
      if (data.room) {
        onSelectRoom(data.room);
      }
      setRoomName('');
      setRoomDescription('');
      setShowCreateForm(false);
      setSuccess(`Room "#${trimmedName}" created.`);
      toast.success(`Room "#${trimmedName}" created`);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to create room.';
      setError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <button
          type="button"
          className="sidebar-profile-btn"
          onClick={() => setShowProfileModal(true)}
          title="Edit profile and avatar"
        >
          <Avatar
            name={user?.displayName || user?.username}
            avatar={user?.avatar}
            size={36}
          />
          <div className="sidebar-profile-text">
            <h1 className="sidebar-brand">Chat App</h1>
            <p className="sidebar-user">
              {user?.displayName || user?.username}
            </p>
          </div>
        </button>
        <div className="sidebar-header-actions">
          {onOpenShortcuts && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (Ctrl+/)"
            >
              ?
            </button>
          )}
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
          >
            {isDark ? '☀️' : '🌙'}
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={logout}>
            Log Out
          </button>
        </div>
      </div>

      {showProfileModal && (
        <ProfileModal onClose={() => setShowProfileModal(false)} />
      )}

      <div className="sidebar-section-header">
        <h2>Rooms</h2>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={() => {
            setError('');
            setSuccess('');
            setShowCreateForm((prev) => !prev);
          }}
        >
          {showCreateForm ? 'Close' : '+ Create Room'}
        </button>
      </div>

      {showCreateForm && (
        <form className="create-room-form" onSubmit={handleCreateRoom} noValidate>
          <input
            type="text"
            placeholder="Room name"
            aria-label="Room name"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Description (optional)"
            aria-label="Room description"
            value={roomDescription}
            onChange={(e) => setRoomDescription(e.target.value)}
          />
          <div className="create-room-actions">
            <button type="submit" className="btn-primary btn-sm" disabled={creating}>
              {creating ? 'Creating...' : 'Create'}
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                setShowCreateForm(false);
                setRoomName('');
                setRoomDescription('');
                setError('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="sidebar-feedback sidebar-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="sidebar-feedback sidebar-success" role="status">
          {success}
        </div>
      )}

      <div className="sidebar-search">
        <input
          ref={inputRef}
          type="search"
          className="sidebar-search-input"
          placeholder="Search rooms... (Ctrl+K)"
          aria-label="Search rooms"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="room-list">
        {loading ? (
          <div className="skeleton-list" aria-label="Loading rooms">
            {[1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="skeleton skeleton-room" />
            ))}
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">
              {searchQuery.trim()
                ? 'No matching rooms found.'
                : 'You have not joined any rooms.'}
            </p>
            <p className="empty-state-subtitle">
              {searchQuery.trim()
                ? 'Try a different keyword.'
                : 'Create your first room above to start chatting.'}
            </p>
          </div>
        ) : (
          <>
            {!searchQuery.trim() && !rooms.some((room) => isMember(room)) && (
              <p className="empty-state-hint">
                You have not joined any rooms. Click Join on a room below.
              </p>
            )}
            {filteredRooms.map((room) => {
            const active = activeRoom?._id === room._id;
            const joined = isMember(room);
            const unread = unreadCounts[room._id] || 0;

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

                {joined && unread > 0 && (
                  <span
                    className="unread-badge"
                    aria-label={`${unread} unread message${unread === 1 ? '' : 's'}`}
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}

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
          })}
          </>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
