import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

export const getRoomMessages = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    const room = await Room.findById(id);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    const isMember = room.members.some(
      (memberId) => memberId.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return res
        .status(403)
        .json({ message: 'You must join this room to view its messages' });
    }

    const messages = await Message.find({ room: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('sender', 'username');

    return res.status(200).json({ messages: messages.reverse() });
  } catch (error) {
    console.error('Get room messages error:', error.message);
    return res.status(500).json({ message: 'Server error while fetching messages' });
  }
};
