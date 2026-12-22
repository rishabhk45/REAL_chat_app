import { useEffect, useRef, useState } from 'react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

const formatTime = (isoString) => {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
};

function ChatRoom({ room }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const loadMessages = async () => {
      setLoading(true);
      setError('');
      setMessages([]);
      try {
        const { data } = await api.get(`/rooms/${room._id}/messages`);
        if (!cancelled) {
          const history = data.messages || [];
          setMessages((prev) => {
            const seen = new Set(history.map((m) => m._id));
            const extra = prev.filter((m) => !seen.has(m._id));
            return [...history, ...extra];
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to load message history.');
          setMessages([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [room._id]);

  useEffect(() => {
    if (!socket || !room._id) return;

    const joinCurrentRoom = () => {
      socket.emit('joinRoom', room._id, (ack) => {
        if (ack && !ack.ok && ack.error) {
          setError(ack.error);
        }
      });
    };

    const handleNewMessage = (incoming) => {
      const incomingRoomId =
        typeof incoming?.room === 'string' ? incoming.room : incoming?.room?._id;
      if (incomingRoomId !== room._id) return;

      setMessages((prev) => {
        if (prev.some((msg) => msg._id === incoming._id)) {
          return prev;
        }
        return [...prev, incoming];
      });
    };

    const handleSocketError = (payload) => {
      if (payload?.message) {
        setError(payload.message);
      }
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('roomError', handleSocketError);
    socket.on('messageError', handleSocketError);
    socket.on('connect', joinCurrentRoom);

    if (socket.connected) {
      joinCurrentRoom();
    }

    return () => {
      socket.emit('leaveRoom', room._id);
      socket.off('newMessage', handleNewMessage);
      socket.off('roomError', handleSocketError);
      socket.off('messageError', handleSocketError);
      socket.off('connect', joinCurrentRoom);
    };
  }, [socket, room._id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendCurrentMessage = () => {
    const trimmed = draft.trim();
    if (!trimmed || !socket || !connected) return;

    setError('');
    const previousDraft = draft;
    setDraft('');

    socket.emit('sendMessage', { roomId: room._id, content: trimmed }, (ack) => {
      if (ack && !ack.ok) {
        setError(ack.error || 'Failed to send message.');
        setDraft(previousDraft);
      }
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendCurrentMessage();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendCurrentMessage();
    }
  };

  return (
    <section className="chat-room">
      <header className="chat-header">
        <div>
          <h2 className="chat-header-title"># {room.name}</h2>
          {room.description && (
            <p className="chat-header-desc">{room.description}</p>
          )}
        </div>
        <span className="chat-member-count">
          {room.members?.length || 0} member{room.members?.length === 1 ? '' : 's'}
        </span>
      </header>

      {error && (
        <div className="sidebar-feedback sidebar-error chat-inline-error" role="alert">
          {error}
        </div>
      )}

      <div className="message-list">
        {loading ? (
          <p className="chat-status">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="chat-status">No messages yet. Start the conversation!</p>
        ) : (
          messages.map((message) => {
            const senderId =
              typeof message.sender === 'string'
                ? message.sender
                : message.sender?._id;
            const senderName =
              typeof message.sender === 'object'
                ? message.sender?.username || 'Unknown'
                : 'Unknown';
            const isOwn = senderId === user?._id;

            return (
              <div
                key={message._id}
                className={`message-row ${isOwn ? 'own' : ''}`}
              >
                <div className={`message-bubble ${isOwn ? 'own' : ''}`}>
                  <div className="message-meta">
                    <span className="message-sender">
                      {isOwn ? 'You' : senderName}
                    </span>
                    <span className="message-time">
                      {formatTime(message.createdAt)}
                    </span>
                  </div>
                  <p className="message-content">{message.content}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form className="message-input-form" onSubmit={handleSubmit}>
        <textarea
          rows={1}
          className="message-input"
          placeholder={
            connected
              ? `Message #${room.name} (Enter to send, Shift+Enter for new line)`
              : 'Connecting to chat server...'
          }
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={1000}
          disabled={!connected}
        />
        <button
          type="submit"
          className="btn-primary message-send-btn"
          disabled={!connected || !draft.trim()}
        >
          Send
        </button>
      </form>
    </section>
  );
}

export default ChatRoom;
