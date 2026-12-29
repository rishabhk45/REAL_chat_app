import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import ConfirmModal from './ConfirmModal.jsx';

const GROUP_WINDOW_MS = 5 * 60 * 1000;
const NEAR_BOTTOM_THRESHOLD_PX = 100;
const TYPING_TIMEOUT_MS = 2000;
const TYPING_DEBOUNCE_MS = 800;
const PAGE_LIMIT = 20;
const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🔥'];

const groupReactions = (reactions, currentUserId) => {
  const map = new Map();
  if (!Array.isArray(reactions)) return [];

  for (const reaction of reactions) {
    if (!reaction?.emoji) continue;
    const reactorId =
      typeof reaction.userId === 'string'
        ? reaction.userId
        : reaction.userId?._id;
    if (!map.has(reaction.emoji)) {
      map.set(reaction.emoji, { emoji: reaction.emoji, count: 0, reactedByMe: false });
    }
    const entry = map.get(reaction.emoji);
    entry.count += 1;
    if (reactorId && reactorId === currentUserId) {
      entry.reactedByMe = true;
    }
  }

  return Array.from(map.values());
};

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

function ChatRoom({ room, onOnlineUsersChange, onRoomExited }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteMessageId, setConfirmDeleteMessageId] = useState(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
  const [roomActionLoading, setRoomActionLoading] = useState(false);
  const [openPickerId, setOpenPickerId] = useState(null);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);

  const listRef = useRef(null);
  const bottomRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const forceScrollRef = useRef(true);
  const scrollRestoreRef = useRef(null);
  const skipNextAutoScrollRef = useRef(false);
  const typingTimersRef = useRef(new Map());
  const typingEmitTimerRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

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
    scrollRestoreRef.current = null;
    setHasUnreadBelow(false);
    setHasMore(false);
    setReplyingTo(null);
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults(null);

    const loadMessages = async () => {
      setLoading(true);
      setError('');
      setMessages([]);
      try {
        const { data } = await api.get(
          `/rooms/${room._id}/messages?limit=${PAGE_LIMIT}`
        );
        if (!cancelled) {
          const history = data.messages || [];
          setHasMore(Boolean(data.hasMore));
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

    const handleUserTyping = (payload) => {
      if (payload?.roomId !== room._id || !payload?.user?._id) return;
      const typingId = payload.user._id;
      if (typingId === user?._id) return;

      setTypingUsers((prev) => ({
        ...prev,
        [typingId]: payload.user.username || 'Someone',
      }));

      if (typingTimersRef.current.has(typingId)) {
        clearTimeout(typingTimersRef.current.get(typingId));
      }

      const timer = setTimeout(() => {
        typingTimersRef.current.delete(typingId);
        setTypingUsers((prev) => {
          if (!(typingId in prev)) return prev;
          const next = { ...prev };
          delete next[typingId];
          return next;
        });
      }, TYPING_TIMEOUT_MS);

      typingTimersRef.current.set(typingId, timer);
    };

    const handleMessageDeleted = (payload) => {
      if (payload?.roomId !== room._id || !payload?.messageId) return;
      skipNextAutoScrollRef.current = true;
      setMessages((prev) => prev.filter((msg) => msg._id !== payload.messageId));
    };

    const handleMessageUpdated = (payload) => {
      if (payload?.roomId !== room._id || !payload?.message?._id) return;
      skipNextAutoScrollRef.current = true;
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === payload.message._id ? payload.message : msg
        )
      );
    };

    const handleReactionUpdated = (payload) => {
      if (payload?.roomId !== room._id || !payload?.messageId) return;
      skipNextAutoScrollRef.current = true;
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === payload.messageId
            ? { ...msg, reactions: payload.reactions || [] }
            : msg
        )
      );
    };

    const handleSocketError = (payload) => {
      if (payload?.message) {
        setError(payload.message);
      }
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('onlineUsers', handleOnlineUsers);
    socket.on('userTyping', handleUserTyping);
    socket.on('messageDeleted', handleMessageDeleted);
    socket.on('messageUpdated', handleMessageUpdated);
    socket.on('reactionUpdated', handleReactionUpdated);
    socket.on('roomError', handleSocketError);
    socket.on('messageError', handleSocketError);
    socket.on('connect', joinCurrentRoom);

    if (socket.connected) {
      joinCurrentRoom();
    }

    const activeTimers = typingTimersRef.current;

    return () => {
      socket.emit('leaveRoom', room._id);
      onOnlineUsersChange?.([]);
      setTypingUsers({});
      setOpenPickerId(null);
      for (const timer of activeTimers.values()) {
        clearTimeout(timer);
      }
      activeTimers.clear();
      if (typingEmitTimerRef.current) {
        clearTimeout(typingEmitTimerRef.current);
        typingEmitTimerRef.current = null;
      }
      socket.off('newMessage', handleNewMessage);
      socket.off('onlineUsers', handleOnlineUsers);
      socket.off('userTyping', handleUserTyping);
      socket.off('messageDeleted', handleMessageDeleted);
      socket.off('messageUpdated', handleMessageUpdated);
      socket.off('reactionUpdated', handleReactionUpdated);
      socket.off('roomError', handleSocketError);
      socket.off('messageError', handleSocketError);
      socket.off('connect', joinCurrentRoom);
    };
  }, [socket, room._id, user?._id, onOnlineUsersChange]);

  useLayoutEffect(() => {
    const restore = scrollRestoreRef.current;
    const el = listRef.current;
    if (!restore || !el) return;
    const heightDelta = el.scrollHeight - restore.scrollHeight;
    el.scrollTop = restore.scrollTop + heightDelta;
    scrollRestoreRef.current = null;
    skipNextAutoScrollRef.current = true;
  }, [messages]);

  useEffect(() => {
    if (loading || messages.length === 0) return;

    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false;
      return;
    }

    if (forceScrollRef.current) {
      scrollToBottom('auto');
      forceScrollRef.current = false;
    } else if (isNearBottomRef.current) {
      scrollToBottom('smooth');
    }
  }, [messages, loading]);

  const handleLoadOlder = async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;

    const el = listRef.current;
    const oldestId = messages[0]._id;
    const snapshot = el
      ? { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop }
      : null;

    setLoadingOlder(true);
    setError('');

    try {
      const { data } = await api.get(
        `/rooms/${room._id}/messages?before=${oldestId}&limit=${PAGE_LIMIT}`
      );
      const older = data.messages || [];
      setHasMore(Boolean(data.hasMore));
      if (older.length > 0) {
        scrollRestoreRef.current = snapshot;
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m._id));
          const uniqueOlder = older.filter((m) => !seen.has(m._id));
          return [...uniqueOlder, ...prev];
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const emitTyping = () => {
    if (!socket || !connected || !room._id) return;
    const now = Date.now();
    const elapsed = now - lastTypingEmitRef.current;

    if (elapsed >= TYPING_DEBOUNCE_MS) {
      lastTypingEmitRef.current = now;
      socket.emit('typing', room._id);
      return;
    }

    if (typingEmitTimerRef.current) return;
    typingEmitTimerRef.current = setTimeout(() => {
      typingEmitTimerRef.current = null;
      lastTypingEmitRef.current = Date.now();
      socket.emit('typing', room._id);
    }, TYPING_DEBOUNCE_MS - elapsed);
  };

  const handleDraftChange = (e) => {
    const value = e.target.value;
    setDraft(value);
    if (value.trim()) {
      emitTyping();
    }
  };

  const typingNames = Object.values(typingUsers);
  let typingText = '';
  if (typingNames.length === 1) {
    typingText = `${typingNames[0]} is typing...`;
  } else if (typingNames.length === 2) {
    typingText = `${typingNames[0]} and ${typingNames[1]} are typing...`;
  } else if (typingNames.length > 2) {
    typingText = `${typingNames.length} people are typing...`;
  }

  const handleCopyMessage = async (content) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Unable to copy message');
    }
  };

  const handleToggleReaction = (messageId, emoji) => {
    if (!socket || !connected) return;
    setError('');
    setOpenPickerId(null);
    socket.emit('toggleReaction', { messageId, emoji }, (ack) => {
      if (ack && !ack.ok && ack.error) {
        setError(ack.error);
      }
    });
  };

  const startEditingMessage = (message) => {
    setEditingMessageId(message._id);
    setEditDraft(message.content || '');
  };

  const cancelEditingMessage = () => {
    setEditingMessageId(null);
    setEditDraft('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const trimmed = editDraft.trim();
    if (!trimmed || !editingMessageId) return;

    setSavingEdit(true);
    try {
      const { data } = await api.patch(`/messages/${editingMessageId}`, {
        content: trimmed,
      });
      if (data?.message) {
        skipNextAutoScrollRef.current = true;
        setMessages((prev) =>
          prev.map((msg) => (msg._id === data.message._id ? data.message : msg))
        );
      }
      cancelEditingMessage();
      toast.success('Message updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to edit message');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = (messageId) => {
    setConfirmDeleteMessageId(messageId);
  };

  const confirmDeleteMessage = async () => {
    const messageId = confirmDeleteMessageId;
    if (!messageId) return;

    setError('');
    setDeletingId(messageId);
    try {
      await api.delete(`/messages/${messageId}`);
      setMessages((prev) => prev.filter((msg) => msg._id !== messageId));
      setConfirmDeleteMessageId(null);
      toast.success('Message deleted');
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to delete message.';
      setError(message);
      toast.error(message);
    } finally {
      setDeletingId(null);
    }
  };

  const sendCurrentMessage = () => {
    const trimmed = draft.trim();
    if (!trimmed || !socket || !connected) return;

    setError('');
    const previousDraft = draft;
    const previousReply = replyingTo;
    setDraft('');
    setReplyingTo(null);

    const payload = { roomId: room._id, content: trimmed };
    if (previousReply?._id) {
      payload.replyTo = previousReply._id;
    }

    socket.emit('sendMessage', payload, (ack) => {
      if (ack && !ack.ok) {
        setError(ack.error || 'Failed to send message.');
        setDraft(previousDraft);
        setReplyingTo(previousReply);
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

  const creatorId =
    typeof room.createdBy === 'string' ? room.createdBy : room.createdBy?._id;
  const isCreator = Boolean(creatorId && user?._id && creatorId === user._id);

  const handleLeaveRoom = async () => {
    setRoomActionLoading(true);
    try {
      await api.post(`/rooms/${room._id}/leave`);
      toast.success(`Left #${room.name}`);
      onRoomExited?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to leave room');
    } finally {
      setRoomActionLoading(false);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    setRoomActionLoading(true);
    try {
      await api.delete(`/rooms/${room._id}`);
      toast.success(`Deleted #${room.name}`);
      setConfirmDeleteRoom(false);
      onRoomExited?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete room');
    } finally {
      setRoomActionLoading(false);
    }
  };

  const handleSearchMessages = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }

    setSearching(true);
    try {
      const { data } = await api.get(
        `/rooms/${room._id}/messages/search?q=${encodeURIComponent(q)}`
      );
      setSearchResults(data.messages || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Search failed');
    } finally {
      setSearching(false);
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
        <div className="chat-header-actions">
          <span className="chat-member-count">
            {room.members?.length || 0} member{room.members?.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => {
              setShowSearch((prev) => !prev);
              setSearchResults(null);
            }}
            aria-label="Toggle message search"
          >
            {showSearch ? 'Close Search' : 'Search'}
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={handleLeaveRoom}
            disabled={roomActionLoading}
          >
            Leave
          </button>
          {isCreator && (
            <button
              type="button"
              className="btn-danger btn-sm"
              onClick={() => setConfirmDeleteRoom(true)}
              disabled={roomActionLoading}
            >
              Delete Room
            </button>
          )}
        </div>
      </header>

      {showSearch && (
        <div className="chat-search-panel">
          <form className="chat-search-form" onSubmit={handleSearchMessages}>
            <input
              type="search"
              className="sidebar-search-input"
              placeholder={`Search in #${room.name}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn-primary btn-sm" disabled={searching}>
              {searching ? 'Searching...' : 'Find'}
            </button>
          </form>

          {searchResults && (
            <div className="chat-search-results">
              {searchResults.length === 0 ? (
                <p className="sidebar-muted">No matching messages found.</p>
              ) : (
                searchResults.map((item) => (
                  <div key={item._id} className="chat-search-result-item">
                    <div className="message-meta">
                      <span className="message-sender">
                        {getSenderName(item)}
                      </span>
                      <span className="message-time">
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>
                    <p className="message-content">{item.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="sidebar-feedback sidebar-error chat-inline-error" role="alert">
          {error}
        </div>
      )}

      <div className="message-list-wrapper">
        <div className="message-list" ref={listRef} onScroll={handleScroll}>
          {hasMore && !loading && (
            <div className="load-older-wrapper">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleLoadOlder}
                disabled={loadingOlder}
              >
                {loadingOlder ? 'Loading...' : 'Load older messages'}
              </button>
            </div>
          )}
          {loading ? (
            <div className="skeleton-messages" aria-label="Loading messages">
              {[false, true, false, false, true, false].map((isOwnSkel, idx) => (
                <div
                  key={idx}
                  className={`message-row ${isOwnSkel ? 'own' : ''}`}
                >
                  <div
                    className={`skeleton skeleton-message ${
                      isOwnSkel ? 'own' : ''
                    }`}
                  />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state chat-empty-state">
              <p className="empty-state-title">No messages yet. Say hello!</p>
              <p className="empty-state-subtitle">
                Send the first message in #{room.name}.
              </p>
            </div>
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
              const groupedReactions = groupReactions(message.reactions, user?._id);

              return (
                <div
                  key={message._id}
                  className={`message-row ${isOwn ? 'own' : ''} ${
                    isGrouped ? 'grouped' : ''
                  }`}
                >
                  <div className={`message-stack ${isOwn ? 'own' : ''}`}>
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
                      {message.replyTo && typeof message.replyTo === 'object' && (
                        <div className={`reply-quote ${isOwn ? 'own' : ''}`}>
                          <span className="reply-quote-author">
                            {message.replyTo.sender?.username || 'Message'}
                          </span>
                          <span className="reply-quote-text">
                            {message.replyTo.content}
                          </span>
                        </div>
                      )}

                      {editingMessageId === message._id ? (
                        <form className="edit-message-form" onSubmit={handleSaveEdit}>
                          <textarea
                            rows={2}
                            className="edit-message-input"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            maxLength={1000}
                            autoFocus
                          />
                          <div className="edit-message-actions">
                            <button
                              type="button"
                              className="message-action-btn"
                              onClick={cancelEditingMessage}
                              disabled={savingEdit}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="message-action-btn save"
                              disabled={savingEdit || !editDraft.trim()}
                            >
                              {savingEdit ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <p className="message-content">
                            {message.content}
                            {message.editedAt && (
                              <span className="message-edited-tag"> (edited)</span>
                            )}
                          </p>
                          <div className="message-footer">
                            {isGrouped && (
                              <span className="message-time-compact">
                                {formatTimestamp(message.createdAt)}
                              </span>
                            )}
                            <button
                              type="button"
                              className={`message-inline-btn ${isOwn ? 'own' : ''}`}
                              onClick={() => setReplyingTo(message)}
                              aria-label="Reply to message"
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              className={`message-inline-btn ${isOwn ? 'own' : ''}`}
                              onClick={() => handleCopyMessage(message.content)}
                              aria-label="Copy message"
                            >
                              Copy
                            </button>
                            {isOwn && (
                              <button
                                type="button"
                                className="message-delete-btn"
                                onClick={() => startEditingMessage(message)}
                                aria-label="Edit message"
                              >
                                Edit
                              </button>
                            )}
                            {isOwn && (
                              <button
                                type="button"
                                className="message-delete-btn"
                                onClick={() => handleDeleteMessage(message._id)}
                                disabled={deletingId === message._id}
                                aria-label="Delete message"
                              >
                                {deletingId === message._id ? 'Deleting...' : 'Delete'}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div className={`message-reactions ${isOwn ? 'own' : ''}`}>
                      {groupedReactions.map((r) => (
                        <button
                          key={r.emoji}
                          type="button"
                          className={`reaction-pill ${r.reactedByMe ? 'active' : ''}`}
                          onClick={() => handleToggleReaction(message._id, r.emoji)}
                          disabled={!connected}
                        >
                          <span>{r.emoji}</span>
                          <span>{r.count}</span>
                        </button>
                      ))}

                      <button
                        type="button"
                        className="reaction-add-btn"
                        aria-label="Add reaction"
                        onClick={() =>
                          setOpenPickerId((prevId) =>
                            prevId === message._id ? null : message._id
                          )
                        }
                        disabled={!connected}
                      >
                        +
                      </button>

                      {openPickerId === message._id && (
                        <div className="reaction-picker" role="menu">
                          {REACTION_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className="reaction-picker-btn"
                              onClick={() => handleToggleReaction(message._id, emoji)}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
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

      <div className="typing-indicator" aria-live="polite">
        {typingText}
      </div>

      {replyingTo && (
        <div className="reply-preview-bar">
          <div className="reply-preview-content">
            <span className="reply-preview-label">
              Replying to {getSenderName(replyingTo)}
            </span>
            <span className="reply-preview-text">{replyingTo.content}</span>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReplyingTo(null)}
            aria-label="Cancel reply"
          >
            ✕
          </button>
        </div>
      )}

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
          onChange={handleDraftChange}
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

      {confirmDeleteMessageId && (
        <ConfirmModal
          title="Delete message?"
          message="This message will be permanently deleted for everyone in this room."
          confirmLabel="Delete"
          danger
          loading={deletingId === confirmDeleteMessageId}
          onConfirm={confirmDeleteMessage}
          onCancel={() => setConfirmDeleteMessageId(null)}
        />
      )}

      {confirmDeleteRoom && (
        <ConfirmModal
          title={`Delete #${room.name}?`}
          message="This permanently removes the room and all messages in it for every member."
          confirmLabel="Delete Room"
          danger
          loading={roomActionLoading}
          onConfirm={handleConfirmDeleteRoom}
          onCancel={() => setConfirmDeleteRoom(false)}
        />
      )}
    </section>
  );
}

export default ChatRoom;
