import { useState } from 'react';
import Sidebar from '../components/Sidebar.jsx';
import './ChatHome.css';

function ChatHome() {
  const [activeRoom, setActiveRoom] = useState(null);

  return (
    <div className="chat-layout">
      <Sidebar activeRoom={activeRoom} onSelectRoom={setActiveRoom} />
      <main className="chat-main">
        {activeRoom ? (
          <div className="chat-placeholder">
            <h2># {activeRoom.name}</h2>
            <p>{activeRoom.description || 'Room selected.'}</p>
          </div>
        ) : (
          <div className="chat-placeholder">
            <h2>Select a room</h2>
            <p>Choose or join a room from the sidebar to start chatting.</p>
          </div>
        )}
      </main>
    </div>
  );
}

export default ChatHome;
