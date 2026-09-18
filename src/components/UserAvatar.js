import { getInitials } from '../utils/identity';

function UserAvatar({ profile, className = '', alt }) {
  const displayName = profile?.displayName || 'Group member';
  const classes = `user-avatar ${className}`.trim();
  if (profile?.photoURL) return <span className={classes}><img src={profile.photoURL} alt={alt || `${displayName} avatar`} /></span>;
  return <span className={classes} aria-label={alt || displayName}>{getInitials(displayName)}</span>;
}

export default UserAvatar;
