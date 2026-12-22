import mongoose from 'mongoose';
import Room from '../models/Room.js';

export const registerChatHandlers = (_io, socket) => {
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
};
