import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { PRESET_AVATARS } from '../utils/avatars.js';
import Avatar from './Avatar.jsx';

function ProfileModal({ onClose }) {
  const { user, updateProfile } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);

  const previewName = displayName.trim() || user?.username || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        avatar,
        bio: bio.trim(),
      });
      toast.success('Profile updated');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 id="profile-modal-title" className="modal-title">
          Edit Profile
        </h2>

        <div className="profile-preview">
          <Avatar name={previewName} avatar={avatar} size={64} />
          <div>
            <p className="profile-preview-name">{previewName}</p>
            <p className="profile-preview-username">@{user?.username}</p>
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="profile-display-name">Display name</label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={40}
              placeholder={user?.username}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="profile-bio">Bio ({bio.length}/160)</label>
            <textarea
              id="profile-bio"
              rows={2}
              maxLength={160}
              className="profile-bio-input"
              placeholder="Tell others a little about yourself"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <div className="form-group">
            <span className="profile-label">Avatar</span>
            <div className="avatar-grid">
              {PRESET_AVATARS.map((option) => (
                <button
                  key={option.id || 'initials'}
                  type="button"
                  className={`avatar-option ${
                    avatar === option.id ? 'selected' : ''
                  }`}
                  onClick={() => setAvatar(option.id)}
                  title={option.label}
                  aria-label={`Choose ${option.label} avatar`}
                >
                  <Avatar
                    name={previewName}
                    avatar={option.id}
                    size={40}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary btn-sm"
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ProfileModal;
