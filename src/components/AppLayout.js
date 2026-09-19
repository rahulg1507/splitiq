import { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';
import Sidebar from './Sidebar';
import { useProfile } from '../ProfileContext';
import '../dashboard.css';

function AppLayout({ user, authLoading }) {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef(null);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const previousFocus = document.activeElement;
    const sidebar = sidebarRef.current;
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
    const focusable = sidebar ? [...sidebar.querySelectorAll(focusableSelector)] : [];
    focusable[0]?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }
      if (event.key !== 'Tab' || focusable.length < 2) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [sidebarOpen]);

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-layout">
      <Sidebar ref={sidebarRef} user={user} profile={profile} onSignOut={handleSignOut} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main"><header className="mobile-topbar"><button className="mobile-menu-button" type="button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>☰</button><NavBrand /><button className="mobile-user-avatar" type="button" aria-label="Account">{(profile?.displayName || user?.displayName || 'S').slice(0, 1).toUpperCase()}</button></header><div className="app-content"><Outlet context={{ user, authLoading, profile }} /></div></div>
    </div>
  );
}

function NavBrand() {
  return <span className="app-brand app-brand--mobile"><span className="brand-mark" aria-hidden="true">ϟ</span>SplitIQ</span>;
}

export default AppLayout;
