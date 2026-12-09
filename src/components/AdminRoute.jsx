import { Navigate, Outlet, useOutletContext } from 'react-router-dom';
import { getToken } from '../api/auth';
import { isAdmin } from '../utils/access';
export default function AdminRoute() {
  const session = useOutletContext();
  if (!getToken()) return <Navigate to="/login" replace />;
  if (session.loading) return <p role="status">กำลังตรวจสอบสิทธิ์...</p>;
  if (session.error) return <div role="alert"><p>{session.error}</p><button onClick={session.refreshSession}>ลองใหม่</button></div>;
  return isAdmin(session.user) ? <Outlet context={session} /> : <Navigate to="/orders" replace />;
}
