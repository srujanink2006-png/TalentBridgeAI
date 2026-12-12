import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
export default function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Loading your workspace…</div>;
  if (!user) return <Navigate to={roles?.includes('admin') ? '/admin/login' : '/login'} replace/>;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace/>;
  return children;
}
