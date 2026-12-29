import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

// roomId -> Map<userId, { user: { _id, username, avatar }, sockets: Set<socketId> }>
const roomPresence = new Map();
// socketId -> Set<roomId>
const socketRooms = new Map();

const getOnlineUsersForRoom = (roomId) => {
  const membersMap = roomPresence.get(roomId);
  if (!membersMap) return [];
  return Array.from(membersMap.values()).map((entry) => entry.user);
};

const emitOnlineUsers = (io, roomId) => {
  io.to(roomId).emit('onlineUsers', {
    roomId,
    users: getOnlineUsersForRoom(roomId),
  });
};

const addPresence = (io, roomId, socket, user) => {
  const userId = user._id.toString();

  if (!roomPresence.has(roomId)) {
    roomPresence.set(roomId, new Map());
  }
  const membersMap = roomPresence.get(roomId);
  if (!membersMap.has(userId)) {
    membersMap.set(userId, {
      user: {
        _id: userId,
        username: user.username,
        avatar: user.avatar || '',
      },
      sockets: new Set(),
    });
  }
  membersMap.get(userId).sockets.add(socket.id);

  if (!socketRooms.has(socket.id)) {
    socketRooms.set(socket.id, new Set());
  }
  socketRooms.get(socket.id).add(roomId);

  emitOnlineUsers(io, roomId);
};

const removePresence = (io, roomId, socketId, userId) => {
  const membersMap = roomPresence.get(roomId);
  if (membersMap && membersMap.has(userId)) {
    const entry = membersMap.get(userId);
    entry.sockets.delete(socketId);
    if (entry.sockets.size === 0) {
      membersMap.delete(userId);
    }
    if (membersMap.size === 0) {
      roomPresence.delete(roomId);
    }
  }

  const roomsForSocket = socketRooms.get(socketId);
  if (roomsForSocket) {
    roomsForSocket.delete(roomId);
    if (roomsForSocket.size === 0) {
      socketRooms.delete(socketId);
    }
  }

  emitOnlineUsers(io, roomId);
};

export const registerChatHandlers = (io, socket) => {
  const user = socket.data.user;
  const userId = user._id.toString();

  socket.join(`user:${userId}`);

  socket.on('joinRoom', async (roomId, ack) => {
    try {
      if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) {
        const message = 'Invalid room ID';
        socket.emit('roomError', { message });
        return ack?.({ ok: false, error: message });
      }

      const room = await Room.findById(roomId).select('members');
      if (!room) {
        const message = 'Room not found';
        socket.emit('roomError', { message });
        return ack?.({ ok: false, error: message });
      }

      const isMember = room.members.some(
        (memberId) => memberId.toString() === userId
      );
      if (!isMember) {
        const message = 'You must be a member of this room to join';
        socket.emit('roomError', { message });
        return ack?.({ ok: false, error: message });
      }

      await socket.join(roomId);
      addPresence(io, roomId, socket, user);
      ack?.({ ok: true, roomId });
    } catch (error) {
      console.error('joinRoom error:', error.message);
      const message = 'Failed to join room';
      socket.emit('roomError', { message });
      ack?.({ ok: false, error: message });
    }
  });

  socket.on('leaveRoom', async (roomId, ack) => {
    try {
      if (roomId && typeof roomId === 'string') {
        await socket.leave(roomId);
        removePresence(io, roomId, socket.id, userId);
      }
      ack?.({ ok: true, roomId });
    } catch (error) {
      console.error('leaveRoom error:', error.message);
      ack?.({ ok: false, error: 'Failed to leave room' });
    }
  });

  socket.on('typing', (roomId) => {
    if (!roomId || typeof roomId !== 'string') return;
    if (!socket.rooms.has(roomId)) return;
    socket.to(roomId).emit('userTyping', {
      roomId,
      user: {
        _id: userId,
        username: user.username,
      },
    });
  });

  socket.on('sendMessage', async (payload, ack) => {
    try {
      const { roomId, content, replyTo } = payload ?? {};

      if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) {
        const message = 'Invalid room ID';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const trimmedContent = typeof content === 'string' ? content.trim() : '';
      if (!trimmedContent) {
        const message = 'Message content cannot be empty';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      if (trimmedContent.length > 1000) {
        const message = 'Message cannot exceed 1000 characters';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const room = await Room.findById(roomId).select('members');
      if (!room) {
        const message = 'Room not found';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const isMember = room.members.some(
        (memberId) => memberId.toString() === userId
      );
      if (!isMember) {
        const message = 'You must be a member of this room to send messages';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      let validReplyTo = null;
      if (replyTo) {
        if (!mongoose.Types.ObjectId.isValid(replyTo)) {
          const message = 'Invalid reply message ID';
          socket.emit('messageError', { message });
          return ack?.({ ok: false, error: message });
        }
        const parentMessage = await Message.findOne({ _id: replyTo, room: roomId }).select('_id');
        if (!parentMessage) {
          const message = 'Referenced message not found in this room';
          socket.emit('messageError', { message });
          return ack?.({ ok: false, error: message });
        }
        validReplyTo = parentMessage._id;
      }

      const createdMessage = await Message.create({
        room: roomId,
        sender: user._id,
        content: trimmedContent,
        replyTo: validReplyTo,
      });

      await createdMessage.populate('sender', 'username');
      await createdMessage.populate({
        path: 'replyTo',
        select: 'content sender',
        populate: { path: 'sender', select: 'username' },
      });

      io.to(roomId).emit('newMessage', createdMessage);
      for (const memberId of room.members) {
        const targetId = memberId.toString();
        if (targetId !== userId) {
          io.to(`user:${targetId}`).emit('roomNotification', {
            roomId,
            messageId: createdMessage._id.toString(),
            senderId: userId,
          });
        }
      }
      ack?.({ ok: true, message: createdMessage });
    } catch (error) {
      console.error('sendMessage error:', error.message);
      const message = 'Failed to send message';
      socket.emit('messageError', { message });
      ack?.({ ok: false, error: message });
    }
  });

  socket.on('toggleReaction', async (payload, ack) => {
    try {
      const { messageId, emoji } = payload ?? {};

      if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
        const message = 'Invalid message ID';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const trimmedEmoji = typeof emoji === 'string' ? emoji.trim() : '';
      if (!trimmedEmoji || trimmedEmoji.length > 16) {
        const message = 'Invalid emoji reaction';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const msg = await Message.findById(messageId);
      if (!msg) {
        const message = 'Message not found';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const roomId = msg.room.toString();
      const room = await Room.findById(roomId).select('members');
      const isMember = room?.members.some(
        (memberId) => memberId.toString() === userId
      );
      if (!isMember) {
        const message = 'You must be a member of this room to react';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const existingIndex = msg.reactions.findIndex(
        (r) => r.emoji === trimmedEmoji && r.userId.toString() === userId
      );

      if (existingIndex >= 0) {
        msg.reactions.splice(existingIndex, 1);
      } else {
        msg.reactions.push({ emoji: trimmedEmoji, userId: user._id });
      }

      await msg.save();

      io.to(roomId).emit('reactionUpdated', {
        roomId,
        messageId,
        reactions: msg.reactions,
      });

      ack?.({ ok: true, reactions: msg.reactions });
    } catch (error) {
      console.error('toggleReaction error:', error.message);
      const message = 'Failed to update reaction';
      socket.emit('messageError', { message });
      ack?.({ ok: false, error: message });
    }
  });

  socket.on('disconnect', () => {
    const roomsForSocket = socketRooms.get(socket.id);
    if (!roomsForSocket) return;
    for (const roomId of Array.from(roomsForSocket)) {
      removePresence(io, roomId, socket.id, userId);
    }
  });
};

export { getOnlineUsersForRoom };
