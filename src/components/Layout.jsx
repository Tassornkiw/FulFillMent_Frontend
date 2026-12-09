import { useState } from 'react';
import { Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { logout } from '../api/auth';
import { logger } from '../utils/logger';
import './Layout.css';
import { isAdmin } from '../utils/access';
import { userFullName } from '../utils/userName';
import { useVerifiedSession } from '../hooks/useVerifiedSession';
import LayoutSidebar from './LayoutSidebar';
import LayoutHeader from './LayoutHeader';
import SessionLifecycle from './SessionLifecycle';
import ErrorBoundary from './ErrorBoundary';

function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const { token, session, loading: sessionLoading, pageVerified, verificationBlocked, refreshSession } =
    useVerifiedSession({ pathname: location.pathname, navigate });
  const user = session.user;
  const admin = isAdmin(user);
  const ordersActive = ['/orders', '/order-integration'].includes(location.pathname);
  const [ordersOpen, setOrdersOpen] = useState(ordersActive);
  const managementActive = ['/users', '/roles'].includes(location.pathname);
  const [managementOpen, setManagementOpen] = useState(managementActive);
  const [previousPath, setPreviousPath] = useState(location.pathname);
  if (previousPath !== location.pathname) {
    setPreviousPath(location.pathname);
    if (managementActive) setManagementOpen(true);
    if (ordersActive) setOrdersOpen(true);
  }
  const displayName = userFullName(user);
  const roleName = user?.role || 'User';
  const initials = displayName.slice(0, 2).toUpperCase();

  const pageMeta = location.pathname.startsWith('/users')
    ? { section: 'User Management', title: 'Users' }
    : location.pathname.startsWith('/roles') ? { section: 'User Management', title: 'Roles' }
    : location.pathname.startsWith('/order-integration')
      ? { section: 'Orders', title: 'Order Integration' }
    : { section: 'Orders', title: 'Order List' };

  const handleLogout = () => {
    logger.info('auth.logout');
    logout();
    navigate('/login');
  };

  const profile = { admin, displayName, roleName, initials };
  const navigation = { isMenuOpen, setIsMenuOpen, ordersActive, ordersOpen, setOrdersOpen,
    managementActive, managementOpen, setManagementOpen };

  if (!token) return <Navigate to="/login" replace />;

  return (
    <>
    <div className="app-layout" inert={sessionBlocked || verificationBlocked}>
      {/* Floating Modern Sidebar */}
      <button type="button" className={`sidebar-backdrop ${isMenuOpen ? 'visible' : ''}`} aria-label="ปิดเมนู" onClick={() => setIsMenuOpen(false)} />
      <LayoutSidebar navigation={navigation} profile={profile} onLogout={handleLogout} />

      {/* Main Content Wrapper */}
      <div className="app-content-wrapper">
        {/* Top Navbar */}
        <LayoutHeader profile={profile} pageMeta={pageMeta} managementActive={managementActive}
          isMenuOpen={isMenuOpen} onOpenMenu={() => setIsMenuOpen(true)} />

        {/* Page Content */}
        <main className="app-main">
          <ErrorBoundary key={location.pathname} scope={location.pathname}>
            {pageVerified ? (
              // The parent dialog blocks interaction during a recheck. Keep nested
              // route gates mounted too; fresh permissions apply on check success.
              <Outlet context={{ ...session, loading: false, error: '', refreshSession }} />
            ) : sessionLoading ? (
              <p role="status">กำลังตรวจสอบการเข้าสู่ระบบ…</p>
            ) : session.error ? (
              <div role="alert">
                <p>{session.error}</p>
                <button type="button" onClick={refreshSession}>ลองใหม่</button>
              </div>
            ) : (
              <Outlet context={{ ...session, refreshSession }} />
            )}
          </ErrorBoundary>
        </main>
      </div>
    </div>
    <SessionLifecycle token={token} onBlockedChange={setSessionBlocked}
      verification={verificationBlocked ? { loading: sessionLoading, error: session.error,
        onRetry: refreshSession, onLogout: handleLogout } : null} />
    </>
  );
}

export default Layout;
