import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './Feedback';

/** Renders child routes only for logged-in users; otherwise redirects to /login. */
export function ProtectedRoute() {
  const { user, checking } = useAuth();
  const location = useLocation();

  if (checking) return <Spinner label="Restoring your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** The reverse: logged-in users visiting /login are sent to the app. */
export function GuestRoute() {
  const { user, checking } = useAuth();
  if (checking) return <Spinner label="Restoring your session…" />;
  if (user) return <Navigate to="/" replace />;
  return <Outlet />;
}
