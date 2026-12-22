import { useAuth } from '../context/AuthContext.jsx';
import './Auth.css';

function ChatHome() {
  const { user, logout } = useAuth();

  return (
    <main className="auth-container">
      <div className="auth-card">
        <h1 className="auth-title">Chat App</h1>
        <p className="auth-subtitle">
          Signed in as <strong>{user?.username}</strong> ({user?.email})
        </p>
        <button type="button" className="auth-button" onClick={logout}>
          Log Out
        </button>
      </div>
    </main>
  );
}

export default ChatHome;
