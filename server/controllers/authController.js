import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

const generateToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables');
  }
  return jwt.sign({ userId }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

export const register = async (req, res) => {
  try {
    const { username, email, password } = req.body ?? {};

    const trimmedUsername = typeof username === 'string' ? username.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!trimmedUsername || !normalizedEmail || !rawPassword) {
      return res.status(400).json({ message: 'Username, email, and password are required' });
    }

    if (trimmedUsername.length < 3) {
      return res.status(400).json({ message: 'Username must be at least 3 characters' });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    if (rawPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: trimmedUsername }],
    });

    if (existingUser) {
      const conflictField =
        existingUser.email === normalizedEmail ? 'Email is already registered' : 'Username is already taken';
      return res.status(409).json({ message: conflictField });
    }

    const user = await User.create({
      username: trimmedUsername,
      email: normalizedEmail,
      password: rawPassword,
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const message = Object.values(error.errors)
        .map((err) => err.message)
        .join(', ');
      return res.status(400).json({ message });
    }

    if (error.code === 11000) {
      return res.status(409).json({ message: 'User with this email or username already exists' });
    }

    console.error('Register error:', error.message);
    return res.status(500).json({ message: 'Server error during registration' });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!normalizedEmail || !rawPassword) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user || !(await user.comparePassword(rawPassword))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({ message: 'Server error during login' });
  }
};

export const getMe = async (req, res) => {
  return res.status(200).json({ user: req.user });
};

export const updateProfile = async (req, res, next) => {
  try {
    const updates = {};
    if (typeof req.body.displayName === 'string') {
      updates.displayName = req.body.displayName;
    }
    if (typeof req.body.avatar === 'string') {
      updates.avatar = req.body.avatar;
    }
    if (typeof req.body.bio === 'string') {
      updates.bio = req.body.bio;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json({ user: updatedUser.toJSON() });
  } catch (error) {
    next(error);
  }
};
