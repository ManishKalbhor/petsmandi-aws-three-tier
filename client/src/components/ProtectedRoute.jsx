import { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

// Sends logged-out visitors to the login page and brings them back afterwards.
// With adminOnly, non-admins are sent home (the server also enforces this).
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { user, token } = useContext(AuthContext);
  const location = useLocation();

  if (!user || !token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  if (adminOnly && user.role !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }

  return children;
}
