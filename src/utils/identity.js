export function deriveDisplayName(user) {
  const authName = user?.displayName?.trim();
  if (authName) return authName;

  const emailName = user?.email?.split('@')[0] || '';
  const readable = emailName
    .replace(/[._-]+/g, ' ')
    .replace(/\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!readable) return 'SplitIQ member';
  return readable.split(' ').map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(' ');
}

export function getInitials(displayName) {
  const name = displayName?.trim();
  if (!name) return 'GM';
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export function profileFallback(uid) {
  return { uid, displayName: 'Group member', photoURL: null };
}
