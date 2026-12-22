import { createContext, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { createSocket } from '../socket.js';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setSocket((prev) => {
        if (prev) prev.disconnect();
        return null;
      });
      setConnected(false);
      setConnectionError('');
      return;
    }

    const socketInstance = createSocket(token);
    setSocket(socketInstance);

    const handleConnect = () => {
      setConnected(true);
      setConnectionError('');
    };

    const handleDisconnect = (reason) => {
      setConnected(false);
      if (reason && reason !== 'io client disconnect') {
        toast.error('Disconnected from chat server', { id: 'socket-disconnect' });
      }
    };

    const handleConnectError = (err) => {
      setConnected(false);
      const message = err?.message || 'Unable to connect to real-time server.';
      setConnectionError(message);
      toast.error(message, { id: 'socket-error' });
    };

    socketInstance.on('connect', handleConnect);
    socketInstance.on('disconnect', handleDisconnect);
    socketInstance.on('connect_error', handleConnectError);
    socketInstance.connect();

    return () => {
      socketInstance.off('connect', handleConnect);
      socketInstance.off('disconnect', handleDisconnect);
      socketInstance.off('connect_error', handleConnectError);
      socketInstance.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, isAuthenticated]);

  return (
    <SocketContext.Provider value={{ socket, connected, connectionError }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}

export default SocketContext;
