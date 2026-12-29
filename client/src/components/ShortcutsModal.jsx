import { useEffect } from 'react';

const SHORTCUTS = [
  { keys: 'Enter', description: 'Send message' },
  { keys: 'Shift + Enter', description: 'Insert new line in message' },
  { keys: 'Ctrl + K / Cmd + K', description: 'Focus room search' },
  { keys: 'Ctrl + / / Cmd + /', description: 'Toggle keyboard shortcuts help' },
  { keys: 'Esc', description: 'Close open modal or mobile drawer' },
];

function ShortcutsModal({ onClose }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 id="shortcuts-modal-title" className="modal-title">
          Keyboard Shortcuts
        </h2>
        <ul className="shortcuts-list">
          {SHORTCUTS.map((item) => (
            <li key={item.keys} className="shortcut-row">
              <span className="shortcut-desc">{item.description}</span>
              <kbd className="shortcut-kbd">{item.keys}</kbd>
            </li>
          ))}
        </ul>
        <div className="modal-actions">
          <button type="button" className="btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default ShortcutsModal;
