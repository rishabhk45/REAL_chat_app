import { z } from 'zod';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export const registerSchema = z.object({
  username: z
    .string({ error: 'Username is required' })
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters'),
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .regex(EMAIL_REGEX, 'Please provide a valid email address'),
  password: z
    .string({ error: 'Password is required' })
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password cannot exceed 128 characters'),
});

export const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .regex(EMAIL_REGEX, 'Please provide a valid email address'),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required'),
});

export const createRoomSchema = z.object({
  name: z
    .string({ error: 'Room name is required' })
    .trim()
    .min(1, 'Room name is required')
    .max(50, 'Room name cannot exceed 50 characters'),
  description: z
    .string()
    .trim()
    .max(200, 'Description cannot exceed 200 characters')
    .optional()
    .default(''),
});

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(40, 'Display name cannot exceed 40 characters')
    .optional(),
  avatar: z
    .string()
    .trim()
    .max(300, 'Avatar value is too long')
    .optional(),
  bio: z
    .string()
    .trim()
    .max(160, 'Bio cannot exceed 160 characters')
    .optional(),
});

export const editMessageSchema = z.object({
  content: z
    .string({ error: 'Message content is required' })
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(1000, 'Message cannot exceed 1000 characters'),
});
