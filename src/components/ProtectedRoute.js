import { Navigate, Outlet, useLocation } from 'react-router-dom';

function ProtectedRoute({ user, loading, children }) {
  const location = useLocation();

  if (loading) {
    return <main className="route-loading" aria-live="polite">Checking your session…</main>;
  }

  if (!user) {
    const returnPath = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnPath)}`} replace />;
  }

  return children || <Outlet />;
}

export default ProtectedRoute;
