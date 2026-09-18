import { useState } from 'react';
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

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-layout">
      <Sidebar user={user} profile={profile} onSignOut={handleSignOut} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main"><header className="mobile-topbar"><button className="mobile-menu-button" type="button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>☰</button><NavBrand /><button className="mobile-user-avatar" type="button" aria-label="Account">{(profile?.displayName || user?.displayName || 'S').slice(0, 1).toUpperCase()}</button></header><div className="app-content"><Outlet context={{ user, authLoading, profile }} /></div></div>
    </div>
  );
}

function NavBrand() {
  return <span className="app-brand app-brand--mobile"><span className="brand-mark" aria-hidden="true">ϟ</span>SplitIQ</span>;
}

export default AppLayout;
