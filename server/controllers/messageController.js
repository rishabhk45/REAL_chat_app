import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_SEARCH_RESULTS = 50;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getRoomMessages = async (req, res) => {
  try {
    const { id } = req.params;
    const { before, limit: rawLimit } = req.query;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    const parsedLimit = Number.parseInt(rawLimit, 10);
    const limit = Number.isNaN(parsedLimit)
      ? DEFAULT_LIMIT
      : Math.min(Math.max(parsedLimit, 1), MAX_LIMIT);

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

    const filter = { room: id };

    if (before) {
      if (!mongoose.Types.ObjectId.isValid(before)) {
        return res.status(400).json({ message: 'Invalid cursor message ID' });
      }

      const cursorMessage = await Message.findOne({ _id: before, room: id }).select(
        '_id createdAt'
      );
      if (cursorMessage) {
        filter.$or = [
          { createdAt: { $lt: cursorMessage.createdAt } },
          {
            createdAt: cursorMessage.createdAt,
            _id: { $lt: cursorMessage._id },
          },
        ];
      } else {
        filter._id = { $lt: new mongoose.Types.ObjectId(before) };
      }
    }

    const fetched = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate('sender', 'username')
      .populate({
        path: 'replyTo',
        select: 'content sender',
        populate: { path: 'sender', select: 'username' },
      });

    const hasMore = fetched.length > limit;
    const page = hasMore ? fetched.slice(0, limit) : fetched;
    const messages = page.reverse();
    const nextCursor = messages.length > 0 ? messages[0]._id : null;

    return res.status(200).json({ messages, hasMore, nextCursor });
  } catch (error) {
    console.error('Get room messages error:', error.message);
    return res.status(500).json({ message: 'Server error while fetching messages' });
  }
};

export const searchRoomMessages = async (req, res) => {
  try {
    const { id } = req.params;
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid room ID' });
    }

    if (!rawQuery) {
      return res.status(400).json({ message: 'Search query is required' });
    }

    const room = await Room.findById(id).select('members');
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    const isMember = room.members.some(
      (memberId) => memberId.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return res
        .status(403)
        .json({ message: 'You must join this room to search messages' });
    }

    const regex = new RegExp(escapeRegex(rawQuery), 'i');
    const messages = await Message.find({ room: id, content: regex })
      .sort({ createdAt: -1 })
      .limit(MAX_SEARCH_RESULTS)
      .populate('sender', 'username');

    return res.status(200).json({ messages });
  } catch (error) {
    console.error('Search room messages error:', error.message);
    return res.status(500).json({ message: 'Server error while searching messages' });
  }
};

export const editMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body ?? {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid message ID' });
    }

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: 'You can only edit your own messages' });
    }

    message.content = content;
    message.editedAt = new Date();
    await message.save();

    await message.populate('sender', 'username');
    await message.populate({
      path: 'replyTo',
      select: 'content sender',
      populate: { path: 'sender', select: 'username' },
    });

    const roomId = message.room.toString();
    const io = req.app.get('io');
    if (io) {
      io.to(roomId).emit('messageUpdated', { roomId, message });
    }

    return res.status(200).json({ message });
  } catch (error) {
    console.error('Edit message error:', error.message);
    return res.status(500).json({ message: 'Server error while editing message' });
  }
};

export const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid message ID' });
    }

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: 'You can only delete your own messages' });
    }

    const roomId = message.room.toString();
    await message.deleteOne();

    const io = req.app.get('io');
    if (io) {
      io.to(roomId).emit('messageDeleted', { roomId, messageId: id });
    }

    return res.status(200).json({
      message: 'Message deleted',
      roomId,
      messageId: id,
    });
  } catch (error) {
    console.error('Delete message error:', error.message);
    return res.status(500).json({ message: 'Server error while deleting message' });
  }
};
