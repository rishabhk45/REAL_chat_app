export const PRESET_AVATARS = [
  { id: '', label: 'Initials' },
  { id: 'preset:rocket', label: 'Rocket', emoji: '🚀', bg: '#dbeafe' },
  { id: 'preset:cat', label: 'Cat', emoji: '🐱', bg: '#fef3c7' },
  { id: 'preset:fox', label: 'Fox', emoji: '🦊', bg: '#ffedd5' },
  { id: 'preset:panda', label: 'Panda', emoji: '🐼', bg: '#e5e7eb' },
  { id: 'preset:star', label: 'Star', emoji: '🌟', bg: '#fef9c3' },
  { id: 'preset:music', label: 'Music', emoji: '🎧', bg: '#ede9fe' },
  { id: 'preset:art', label: 'Art', emoji: '🎨', bg: '#fce7f3' },
];

const INITIALS_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#059669',
  '#d97706',
  '#dc2626',
];

export const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const getAvatarColor = (seed = '') => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return INITIALS_COLORS[Math.abs(hash) % INITIALS_COLORS.length];
};

export const findPresetAvatar = (avatarId) =>
  PRESET_AVATARS.find((item) => item.id && item.id === avatarId) || null;
