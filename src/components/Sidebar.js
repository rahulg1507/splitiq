import { NavLink } from 'react-router-dom';
import { useTheme } from '../ThemeContext';

function Sidebar({ user, onSignOut, open, onClose }) {
  const { theme, toggleTheme } = useTheme();
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Account';
  const initials = displayName.slice(0, 1).toUpperCase();
  const navItems = [
    { label: 'Dashboard', path: '/dashboard', icon: '⌂' },
    { label: 'My Groups', path: '/groups', icon: '◉' },
    { label: 'Activity', path: '/activity', icon: '↗' },
    { label: 'Settings', path: '/settings', icon: '⚙' },
  ];

  return (
    <>
      {open && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar--open' : ''}`}>
        <NavLink className="app-brand" to="/dashboard" onClick={onClose}><span className="brand-mark" aria-hidden="true">ϟ</span>SplitIQ</NavLink>
        <p className="sidebar-label">Workspace</p>
        <nav className="sidebar-nav" aria-label="App navigation">
          {navItems.map((item) => <NavLink key={item.label} to={item.path} className={({ isActive }) => `sidebar-link ${isActive ? 'is-active' : ''}`} onClick={onClose}><span aria-hidden="true">{item.icon}</span>{item.label}</NavLink>)}
        </nav>
        <button className="sidebar-theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}><span aria-hidden="true">{theme === 'dark' ? '☼' : '◐'}</span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <div className="sidebar-spacer" />
        <div className="sidebar-account"><div className="user-avatar">{initials}</div><div className="sidebar-account__identity"><strong>{displayName}</strong><small>{user?.email}</small></div><button className="icon-button" type="button" aria-label="Sign out" title="Sign out" onClick={onSignOut}>↪</button></div>
      </aside>
    </>
  );
}

export default Sidebar;
