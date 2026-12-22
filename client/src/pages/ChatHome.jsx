import { useCallback, useEffect, useRef, useState } from 'react';
import ChatRoom from '../components/ChatRoom.jsx';
import OnlineUsers from '../components/OnlineUsers.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import './ChatHome.css';

function ChatHome() {
  const { user } = useAuth();
  const { socket, connectionError } = useSocket();
  const [activeRoom, setActiveRoom] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});

  const activeRoomIdRef = useRef(null);
  const seenMessageIdsRef = useRef(new Set());

  useEffect(() => {
    activeRoomIdRef.current = activeRoom?._id || null;
  }, [activeRoom]);

  const handleSelectRoom = useCallback((room) => {
    setActiveRoom(room);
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

    socket.on('newMessage', handleNewMessage);
    socket.on('roomNotification', handleRoomNotification);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('roomNotification', handleRoomNotification);
    };
  }, [socket, user?._id]);

  return (
    <div className="chat-layout">
      <Sidebar
        activeRoom={activeRoom}
        onSelectRoom={handleSelectRoom}
        unreadCounts={unreadCounts}
      />
      <main className="chat-main">
        {connectionError && (
          <div className="socket-error-banner" role="alert">
            Real-time connection error: {connectionError}
          </div>
        )}
        {activeRoom ? (
          <ChatRoom room={activeRoom} onOnlineUsersChange={setOnlineUsers} />
        ) : (
          <div className="chat-placeholder">
            <h2>Select a room</h2>
            <p>Choose or join a room from the sidebar to start chatting.</p>
          </div>
        )}
      </main>
      {activeRoom && <OnlineUsers users={onlineUsers} />}
    </div>
  );
}

export default ChatHome;
