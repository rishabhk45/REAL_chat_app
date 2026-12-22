import { findPresetAvatar, getAvatarColor, getInitials } from '../utils/avatars.js';

function Avatar({ name = '', avatar = '', size = 36 }) {
  const preset = findPresetAvatar(avatar);
  const style = {
    width: `${size}px`,
    height: `${size}px`,
    fontSize: `${Math.round(size * (preset ? 0.55 : 0.4))}px`,
  };

  if (preset) {
    return (
      <span
        className="user-avatar"
        style={{ ...style, backgroundColor: preset.bg }}
        aria-label={`${name} avatar`}
      >
        {preset.emoji}
      </span>
    );
  }

  return (
    <span
      className="user-avatar initials"
      style={{ ...style, backgroundColor: getAvatarColor(name) }}
      aria-label={`${name} avatar`}
    >
      {getInitials(name)}
    </span>
  );
}

export default Avatar;
