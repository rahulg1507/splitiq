import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import './App.css';
import { auth } from './firebase/config';
import Landing from './pages/Landing';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';

function Dashboard() {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login', { replace: true });
  };

  return (
    <main className="dashboard-placeholder">
      <div className="dashboard-placeholder__card">
        <span className="brand-mark" aria-hidden="true">ϟ</span>
        <p className="eyebrow">SPLITIQ</p>
        <h1>Authentication successful.</h1>
        <p>Dashboard coming next.</p>
        <button className="button button--primary" type="button" onClick={handleSignOut}>Sign out</button>
      </div>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (currentUser) => {
    setUser(currentUser);
    setAuthLoading(false);
  }), []);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login user={user} authLoading={authLoading} />} />
        <Route path="/dashboard" element={<ProtectedRoute user={user} loading={authLoading}><Dashboard /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
