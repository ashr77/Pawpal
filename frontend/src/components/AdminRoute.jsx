import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Administrator-only pages. This guard only controls what the UI shows:
 * every /api/admin endpoint independently enforces the ADMIN role on the server.
 */
export default function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.role !== 'ADMIN') {
    return (
      <div className="my-5 text-center">
        <h1 className="h3 fw-bold">Administrator access required</h1>
        <p className="text-muted">This page is only available to PawPal administrators.</p>
        <Link to="/" className="btn btn-outline-secondary">Back to Home</Link>
      </div>
    );
  }

  return children;
}
