import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

export const createRoom = async (req, res) => {
  try {
    const { name, description } = req.body ?? {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedDescription = typeof description === 'string' ? description.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ message: 'Room name is required' });
    }

    const existing = await Room.findOne({ name: trimmedName });
    if (existing) {
      return res.status(409).json({ message: 'A room with this name already exists' });
    }

    const room = await Room.create({
      name: trimmedName,
      description: trimmedDescription,
      createdBy: req.user._id,
      members: [req.user._id],
    });

    await room.populate('createdBy', 'username');

    const io = req.app.get('io');
    if (io) {
      io.emit('roomCreated', { room });
    }

    return res.status(201).json({ room });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const message = Object.values(error.errors)
        .map((err) => err.message)
        .join(', ');
      return res.status(400).json({ message });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'A room with this name already exists' });
    }
    console.error('Create room error:', error.message);
    return res.status(500).json({ message: 'Server error while creating room' });
  }
};

export const getRooms = async (_req, res) => {
  try {
    const rooms = await Room.find()
      .populate('createdBy', 'username')
      .sort({ createdAt: -1 });

    return res.status(200).json({ rooms });
  } catch (error) {
    console.error('Get rooms error:', error.message);
    return res.status(500).json({ message: 'Server error while fetching rooms' });
  }
};

export const joinRoom = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    const room = await Room.findByIdAndUpdate(
      id,
      { $addToSet: { members: req.user._id } },
      { returnDocument: 'after' }
    ).populate('createdBy', 'username');

    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('roomUpdated', { room });
    }

    return res.status(200).json({ room });
  } catch (error) {
    console.error('Join room error:', error.message);
    return res.status(500).json({ message: 'Server error while joining room' });
  }
};

export const leaveRoom = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    const room = await Room.findByIdAndUpdate(
      id,
      { $pull: { members: req.user._id } },
      { returnDocument: 'after' }
    ).populate('createdBy', 'username');

    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('roomUpdated', { room });
    }

    return res.status(200).json({ room });
  } catch (error) {
    console.error('Leave room error:', error.message);
    return res.status(500).json({ message: 'Server error while leaving room' });
  }
};

export const deleteRoom = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    const room = await Room.findById(id);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    if (room.createdBy.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: 'Only the room creator can delete this room' });
    }

    await Message.deleteMany({ room: id });
    await room.deleteOne();

    const io = req.app.get('io');
    if (io) {
      io.emit('roomDeleted', { roomId: id });
    }

    return res.status(200).json({ message: 'Room deleted', roomId: id });
  } catch (error) {
    console.error('Delete room error:', error.message);
    return res.status(500).json({ message: 'Server error while deleting room' });
  }
};
