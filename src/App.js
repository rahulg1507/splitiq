import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import './App.css';
import { auth } from './firebase/config';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Groups from './pages/Groups';
import GroupDetails from './pages/GroupDetails';
import GroupAnalytics from './pages/GroupAnalytics';
import GroupReport from './pages/GroupReport';
import Activity from './pages/Activity';
import Settings from './pages/Settings';
import JoinGroup from './pages/JoinGroup';
import Notifications from './pages/Notifications';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (currentUser) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('[SplitIQ] Auth state diagnostics', {
        uid: currentUser?.uid || null,
        email: currentUser?.email || null,
      });
    }
    setUser(currentUser);
    setAuthLoading(false);
  }), []);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login user={user} authLoading={authLoading} />} />
        <Route element={<ProtectedRoute user={user} loading={authLoading}><AppLayout user={user} authLoading={authLoading} /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:groupId/analytics" element={<GroupAnalytics />} />
          <Route path="/groups/:groupId/report" element={<GroupReport />} />
          <Route path="/groups/:groupId" element={<GroupDetails />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/join/:inviteCode" element={<JoinGroup />} />
        </Route>
        <Route path="*" element={<FallbackRoute user={user} loading={authLoading} />} />
      </Routes>
    </BrowserRouter>
  );
}

function FallbackRoute({ user, loading }) {
  if (loading) return <main className="route-loading" aria-live="polite">Checking your session…</main>;
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default App;
