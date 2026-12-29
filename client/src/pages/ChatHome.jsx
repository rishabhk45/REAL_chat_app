import { useCallback, useEffect, useRef, useState } from 'react';
import ChatRoom from '../components/ChatRoom.jsx';
import OnlineUsers from '../components/OnlineUsers.jsx';
import ShortcutsModal from '../components/ShortcutsModal.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import './ChatHome.css';

function ChatHome() {
  const { user } = useAuth();
  const { socket, reconnecting, connectionError } = useSocket();
  const [activeRoom, setActiveRoom] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const activeRoomIdRef = useRef(null);
  const seenMessageIdsRef = useRef(new Set());
  const roomSearchInputRef = useRef(null);

  useEffect(() => {
    activeRoomIdRef.current = activeRoom?._id || null;
  }, [activeRoom]);

  useEffect(() => {
    const totalUnread = Object.values(unreadCounts).reduce(
      (sum, count) => sum + (Number.isFinite(count) ? count : 0),
      0
    );
    document.title = totalUnread > 0 ? `(${totalUnread}) Chat App` : 'Chat App';
    return () => {
      document.title = 'Chat App';
    };
  }, [unreadCounts]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setOnlineOpen(false);
        setShowShortcuts(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarOpen(true);
        roomSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectRoom = useCallback((room) => {
    setActiveRoom(room);
    setSidebarOpen(false);
    if (room?._id) {
      setUnreadCounts((prev) => {
        if (!prev[room._id]) return prev;
        const next = { ...prev };
        delete next[room._id];
        return next;
      });
    }
  }, []);

  useEffect(() => {
    if (!socket) return;

    const recordUnread = (roomId, messageId, senderId) => {
      if (!roomId || !messageId) return;
      if (seenMessageIdsRef.current.has(messageId)) return;
      seenMessageIdsRef.current.add(messageId);
      if (senderId && senderId === user?._id) return;
      if (roomId === activeRoomIdRef.current) return;

      setUnreadCounts((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] || 0) + 1,
      }));
    };

    const handleNewMessage = (incoming) => {
      const roomId =
        typeof incoming?.room === 'string' ? incoming.room : incoming?.room?._id;
      const senderId =
        typeof incoming?.sender === 'string'
          ? incoming.sender
          : incoming?.sender?._id;
      recordUnread(roomId, incoming?._id, senderId);
    };

    const handleRoomNotification = (payload) => {
      recordUnread(payload?.roomId, payload?.messageId, payload?.senderId);
    };

    const handleRoomUpdated = (payload) => {
      const updated = payload?.room;
      if (!updated?._id) return;
      setActiveRoom((prev) => (prev?._id === updated._id ? updated : prev));
    };

    const handleRoomDeleted = (payload) => {
      if (!payload?.roomId) return;
      setActiveRoom((prev) => (prev?._id === payload.roomId ? null : prev));
      setUnreadCounts((prev) => {
        if (!prev[payload.roomId]) return prev;
        const next = { ...prev };
        delete next[payload.roomId];
        return next;
      });
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('roomNotification', handleRoomNotification);
    socket.on('roomUpdated', handleRoomUpdated);
    socket.on('roomDeleted', handleRoomDeleted);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('roomNotification', handleRoomNotification);
      socket.off('roomUpdated', handleRoomUpdated);
      socket.off('roomDeleted', handleRoomDeleted);
    };
  }, [socket, user?._id]);

  const anyDrawerOpen = sidebarOpen || onlineOpen;

  return (
    <div className={`chat-layout ${activeRoom ? 'with-online' : ''}`}>
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle rooms menu"
          aria-expanded={sidebarOpen}
          onClick={() => {
            setOnlineOpen(false);
            setSidebarOpen((prev) => !prev);
          }}
        >
          ☰
        </button>
        <span className="mobile-topbar-title">
          {activeRoom ? `# ${activeRoom.name}` : 'Chat App'}
        </span>
        {activeRoom ? (
          <button
            type="button"
            className="mobile-online-btn"
            aria-label="Toggle online users"
            aria-expanded={onlineOpen}
            onClick={() => {
              setSidebarOpen(false);
              setOnlineOpen((prev) => !prev);
            }}
          >
            Online ({onlineUsers.length})
          </button>
        ) : (
          <span className="mobile-topbar-spacer" />
        )}
      </header>

      {anyDrawerOpen && (
        <div
          className="drawer-backdrop"
          aria-hidden="true"
          onClick={() => {
            setSidebarOpen(false);
            setOnlineOpen(false);
          }}
        />
      )}

      <div className={`sidebar-drawer ${sidebarOpen ? 'open' : ''}`}>
        <Sidebar
          activeRoom={activeRoom}
          onSelectRoom={handleSelectRoom}
          unreadCounts={unreadCounts}
          searchInputRef={roomSearchInputRef}
          onOpenShortcuts={() => setShowShortcuts(true)}
        />
      </div>

      <main className="chat-main">
        {reconnecting && (
          <div className="socket-reconnecting-banner" role="status">
            Reconnecting...
          </div>
        )}
        {!reconnecting && connectionError && (
          <div className="socket-error-banner" role="alert">
            Real-time connection error: {connectionError}
          </div>
        )}
        {activeRoom ? (
          <ChatRoom
            room={activeRoom}
            onOnlineUsersChange={setOnlineUsers}
            onRoomExited={() => setActiveRoom(null)}
          />
        ) : (
          <div className="chat-placeholder">
            <h2>Select a room</h2>
            <p>Choose or join a room from the sidebar to start chatting.</p>
          </div>
        )}
      </main>

      {activeRoom && (
        <div className={`online-drawer ${onlineOpen ? 'open' : ''}`}>
          <OnlineUsers users={onlineUsers} />
        </div>
      )}

      {showShortcuts && (
        <ShortcutsModal onClose={() => setShowShortcuts(false)} />
      )}
    </div>
  );
}

export default ChatHome;
