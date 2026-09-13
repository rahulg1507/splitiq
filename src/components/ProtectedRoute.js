import { Navigate } from 'react-router-dom';

function ProtectedRoute({ user, loading, children }) {
  if (loading) {
    return <main className="route-loading" aria-live="polite">Checking your session…</main>;
  }

  return user ? children : <Navigate to="/login" replace />;
}

export default ProtectedRoute;
