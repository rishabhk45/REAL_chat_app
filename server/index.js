import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { Server } from 'socket.io';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import socketAuth from './middleware/socketAuth.js';
import { errorHandler, notFound } from './middleware/errorMiddleware.js';
import AppError from './utils/AppError.js';
import { registerChatHandlers } from './socket/chatHandlers.js';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 5000;

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, '');

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const corsOriginCheck = (origin, callback) => {
  if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
    return callback(null, true);
  }
  return callback(new AppError(`Origin not allowed by CORS: ${origin}`, 403));
};

const corsOptions = {
  origin: corsOriginCheck,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

const io = new Server(httpServer, {
  cors: {
    origin: corsOriginCheck,
    credentials: true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.set('trust proxy', 1);
app.set('io', io);
app.disable('x-powered-by');

app.use(helmet());
app.use(cors(corsOptions));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10kb' }));

app.get('/', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'REAL Chat App API',
    health: '/api/health',
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/messages', messageRoutes);

// Optional: serve the built React frontend from the same Node process
// when SERVE_CLIENT=true and client/dist exists. By default, frontend (Vercel)
// and backend (Render) deploy separately.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistPath = path.resolve(__dirname, '../client/dist');

if (
  process.env.NODE_ENV === 'production' &&
  process.env.SERVE_CLIENT === 'true' &&
  fs.existsSync(path.join(clientDistPath, 'index.html'))
) {
  app.use(express.static(clientDistPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

io.use(socketAuth);

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id} (${socket.data.user?.username})`);

  registerChatHandlers(io, socket);

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id} (${socket.data.user?.username})`);
  });
});

const startServer = async () => {
  if (!process.env.JWT_SECRET) {
    console.error('Startup error: JWT_SECRET is not defined in environment variables');
    process.exit(1);
  }

  await connectDB();

  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();

export { io, allowedOrigins };
