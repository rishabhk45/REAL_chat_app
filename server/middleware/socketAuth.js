import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const socketAuth = async (socket, next) => {
  const rawToken = socket.handshake.auth?.token;

  if (!rawToken || typeof rawToken !== 'string') {
    return next(new Error('Authentication error: token missing'));
  }

  const token = rawToken.startsWith('Bearer ')
    ? rawToken.slice(7).trim()
    : rawToken.trim();

  if (!token) {
    return next(new Error('Authentication error: token missing'));
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('Socket auth error: JWT_SECRET is not defined in environment variables');
    return next(new Error('Server configuration error'));
  }

  try {
    const decoded = jwt.verify(token, secret);
    const user = await User.findById(decoded.userId).select('-password');

    if (!user) {
      return next(new Error('Authentication error: user not found'));
    }

    socket.data.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new Error('Authentication error: token expired'));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new Error('Authentication error: invalid token'));
    }
    console.error('Socket auth error:', error.message);
    return next(new Error('Authentication error'));
  }
};

export default socketAuth;
