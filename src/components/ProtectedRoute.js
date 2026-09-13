import { Navigate, Outlet } from 'react-router-dom';

function ProtectedRoute({ user, loading, children }) {
  if (loading) {
    return <main className="route-loading" aria-live="polite">Checking your session…</main>;
  }

  if (!user) return <Navigate to="/login" replace />;

  return children || <Outlet />;
}

export default ProtectedRoute;
