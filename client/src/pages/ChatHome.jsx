import { useState } from 'react';
import ChatRoom from '../components/ChatRoom.jsx';
import OnlineUsers from '../components/OnlineUsers.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import './ChatHome.css';

function ChatHome() {
  const [activeRoom, setActiveRoom] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const { connectionError } = useSocket();

  return (
    <div className="chat-layout">
      <Sidebar activeRoom={activeRoom} onSelectRoom={setActiveRoom} />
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
