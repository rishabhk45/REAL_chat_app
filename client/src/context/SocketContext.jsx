import { createContext, useContext, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { createSocket } from '../socket.js';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const wasDisconnectedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setSocket((prev) => {
        if (prev) prev.disconnect();
        return null;
      });
      setConnected(false);
      setReconnecting(false);
      setConnectionError('');
      wasDisconnectedRef.current = false;
      return;
    }

    const socketInstance = createSocket(token);
    setSocket(socketInstance);

    const handleConnect = () => {
      setConnected(true);
      setReconnecting(false);
      setConnectionError('');
      if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false;
        toast.success('Reconnected to chat server', { id: 'socket-reconnected' });
      }
    };

    const handleDisconnect = (reason) => {
      setConnected(false);
      if (reason && reason !== 'io client disconnect') {
        wasDisconnectedRef.current = true;
        setReconnecting(true);
        toast.error('Disconnected from chat server', { id: 'socket-disconnect' });
      }
    };

    const handleConnectError = (err) => {
      setConnected(false);
      if (wasDisconnectedRef.current) {
        setReconnecting(true);
      }
      const message = err?.message || 'Unable to connect to real-time server.';
      setConnectionError(message);
      toast.error(message, { id: 'socket-error' });
    };

    const handleReconnectAttempt = () => {
      setReconnecting(true);
    };

    const handleReconnectFailed = () => {
      setReconnecting(false);
      setConnectionError('Could not reconnect to chat server.');
    };

    socketInstance.on('connect', handleConnect);
    socketInstance.on('disconnect', handleDisconnect);
    socketInstance.on('connect_error', handleConnectError);
    socketInstance.io.on('reconnect_attempt', handleReconnectAttempt);
    socketInstance.io.on('reconnect_failed', handleReconnectFailed);
    socketInstance.connect();

    return () => {
      socketInstance.off('connect', handleConnect);
      socketInstance.off('disconnect', handleDisconnect);
      socketInstance.off('connect_error', handleConnectError);
      socketInstance.io.off('reconnect_attempt', handleReconnectAttempt);
      socketInstance.io.off('reconnect_failed', handleReconnectFailed);
      socketInstance.disconnect();
      setSocket(null);
      setConnected(false);
      setReconnecting(false);
    };
  }, [token, isAuthenticated]);

  return (
    <SocketContext.Provider
      value={{ socket, connected, reconnecting, connectionError }}
    >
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
