import { useEffect, useRef, useState } from 'react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

const GROUP_WINDOW_MS = 5 * 60 * 1000;
const NEAR_BOTTOM_THRESHOLD_PX = 100;

const getSenderId = (message) =>
  typeof message?.sender === 'string' ? message.sender : message?.sender?._id;

const getSenderName = (message) =>
  typeof message?.sender === 'object'
    ? message.sender?.username || 'Unknown'
    : 'Unknown';

const isSameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const formatTimestamp = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  const now = new Date();
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (isSameDay(date, now)) {
    return time;
  }
  const day = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${day}, ${time}`;
};

function ChatRoom({ room, onOnlineUsersChange }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

  const listRef = useRef(null);
  const bottomRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const forceScrollRef = useRef(true);

  const scrollToBottom = (behavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
    setHasUnreadBelow(false);
    isNearBottomRef.current = true;
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < NEAR_BOTTOM_THRESHOLD_PX;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasUnreadBelow(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    forceScrollRef.current = true;
    isNearBottomRef.current = true;
    setHasUnreadBelow(false);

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

      const isFromSelf = getSenderId(incoming) === user?._id;

      setMessages((prev) => {
        if (prev.some((msg) => msg._id === incoming._id)) {
          return prev;
        }
        return [...prev, incoming];
      });

      if (isFromSelf || isNearBottomRef.current) {
        forceScrollRef.current = true;
      } else {
        setHasUnreadBelow(true);
      }
    };

    const handleOnlineUsers = (payload) => {
      if (payload?.roomId === room._id && Array.isArray(payload.users)) {
        onOnlineUsersChange?.(payload.users);
      }
    };

    const handleSocketError = (payload) => {
      if (payload?.message) {
        setError(payload.message);
      }
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('onlineUsers', handleOnlineUsers);
    socket.on('roomError', handleSocketError);
    socket.on('messageError', handleSocketError);
    socket.on('connect', joinCurrentRoom);

    if (socket.connected) {
      joinCurrentRoom();
    }

    return () => {
      socket.emit('leaveRoom', room._id);
      onOnlineUsersChange?.([]);
      socket.off('newMessage', handleNewMessage);
      socket.off('onlineUsers', handleOnlineUsers);
      socket.off('roomError', handleSocketError);
      socket.off('messageError', handleSocketError);
      socket.off('connect', joinCurrentRoom);
    };
  }, [socket, room._id, user?._id, onOnlineUsersChange]);

  useEffect(() => {
    if (loading || messages.length === 0) return;

    if (forceScrollRef.current) {
      scrollToBottom('auto');
      forceScrollRef.current = false;
    } else if (isNearBottomRef.current) {
      scrollToBottom('smooth');
    }
  }, [messages, loading]);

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

      <div className="message-list-wrapper">
        <div className="message-list" ref={listRef} onScroll={handleScroll}>
          {loading ? (
            <p className="chat-status">Loading messages...</p>
          ) : messages.length === 0 ? (
            <p className="chat-status">No messages yet. Start the conversation!</p>
          ) : (
            messages.map((message, index) => {
              const senderId = getSenderId(message);
              const senderName = getSenderName(message);
              const isOwn = senderId === user?._id;
              const prev = index > 0 ? messages[index - 1] : null;
              const prevTime = prev?.createdAt ? new Date(prev.createdAt) : null;
              const currTime = message.createdAt ? new Date(message.createdAt) : null;

              const isGrouped = Boolean(
                prev &&
                  getSenderId(prev) === senderId &&
                  prevTime &&
                  currTime &&
                  isSameDay(prevTime, currTime) &&
                  currTime - prevTime <= GROUP_WINDOW_MS
              );

              return (
                <div
                  key={message._id}
                  className={`message-row ${isOwn ? 'own' : ''} ${
                    isGrouped ? 'grouped' : ''
                  }`}
                >
                  <div
                    className={`message-bubble ${isOwn ? 'own' : ''} ${
                      isGrouped ? 'grouped' : ''
                    }`}
                  >
                    {!isGrouped && (
                      <div className="message-meta">
                        <span className="message-sender">
                          {isOwn ? 'You' : senderName}
                        </span>
                        <span className="message-time">
                          {formatTimestamp(message.createdAt)}
                        </span>
                      </div>
                    )}
                    <p className="message-content">{message.content}</p>
                    {isGrouped && (
                      <span className="message-time-compact">
                        {formatTimestamp(message.createdAt)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {hasUnreadBelow && (
          <button
            type="button"
            className="jump-to-latest-btn"
            onClick={() => scrollToBottom('smooth')}
          >
            New messages ↓
          </button>
        )}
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
