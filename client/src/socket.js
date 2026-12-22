import { io } from 'socket.io-client';

const rawSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim();
const SOCKET_URL = rawSocketUrl ? rawSocketUrl.replace(/\/+$/, '') : undefined;

export const createSocket = (token) => {
  return io(SOCKET_URL, {
    autoConnect: false,
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  });
};
