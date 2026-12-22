import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

export const registerChatHandlers = (io, socket) => {
  const user = socket.data.user;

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
        (memberId) => memberId.toString() === user._id.toString()
      );
      if (!isMember) {
        const message = 'You must be a member of this room to join';
        socket.emit('roomError', { message });
        return ack?.({ ok: false, error: message });
      }

      await socket.join(roomId);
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
      }
      ack?.({ ok: true, roomId });
    } catch (error) {
      console.error('leaveRoom error:', error.message);
      ack?.({ ok: false, error: 'Failed to leave room' });
    }
  });

  socket.on('sendMessage', async (payload, ack) => {
    try {
      const { roomId, content } = payload ?? {};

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
        (memberId) => memberId.toString() === user._id.toString()
      );
      if (!isMember) {
        const message = 'You must be a member of this room to send messages';
        socket.emit('messageError', { message });
        return ack?.({ ok: false, error: message });
      }

      const createdMessage = await Message.create({
        room: roomId,
        sender: user._id,
        content: trimmedContent,
      });

      await createdMessage.populate('sender', 'username');

      io.to(roomId).emit('newMessage', createdMessage);
      ack?.({ ok: true, message: createdMessage });
    } catch (error) {
      console.error('sendMessage error:', error.message);
      const message = 'Failed to send message';
      socket.emit('messageError', { message });
      ack?.({ ok: false, error: message });
    }
  });
};
