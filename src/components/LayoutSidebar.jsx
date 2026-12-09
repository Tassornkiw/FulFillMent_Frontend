import { NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';

export default function LayoutSidebar({ navigation, profile, onLogout }) {
  const { isMenuOpen, setIsMenuOpen, ordersActive, ordersOpen, setOrdersOpen,
    managementActive, managementOpen, setManagementOpen } = navigation;
  const { admin, initials, displayName, roleName } = profile;
  return (
      <aside className={`app-sidebar ${isMenuOpen ? 'mobile-open' : ''}`}>
        {/* Brand Header */}
        <div className="sidebar-header">
          <div className="sidebar-brand-logo">
            <span className="sidebar-brand-icon-shell">
              <svg viewBox="0 0 32 32" fill="none" className="sidebar-brand-icon">
                <rect width="32" height="32" rx="10" fill="url(#logo-gradient)" />
                <path d="M9 16.5L16 12L23 16.5L16 21L9 16.5Z" stroke="#BAE6FD" strokeWidth="2" strokeLinejoin="round" />
                <path d="M9 20.5L16 25L23 20.5" stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 12.5L16 8L23 12.5" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <defs>
                  <linearGradient id="logo-gradient" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#38BDF8" />
                    <stop offset="1" stopColor="#2563EB" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-title" title={APP_CONFIG.NAME}>
                {APP_CONFIG.NAME.replace(/\s+System$/i, '')}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Section */}
        <div className="sidebar-nav-container">
          <div className="nav-section-title">NAVIGATION</div>
          <nav className="sidebar-nav">
            <div className="management-nav">
              <button type="button" className={`nav-item management-toggle ${ordersActive ? 'group-active' : ''}`} aria-expanded={ordersOpen} aria-controls="orders-submenu" onClick={() => setOrdersOpen(value => !value)}>
                <span className="nav-icon-wrapper"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18M16 10a4 4 0 0 1-8 0" /></svg></span>
                <span className="nav-label">Orders</span>
                <svg className={`management-chevron ${ordersOpen ? 'open' : ''}`} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 5 5 5-5 5" /></svg>
              </button>
              <div id="orders-submenu" className="management-submenu" hidden={!ordersOpen}>
                <NavLink to="/orders" className={({ isActive }) => `management-link ${isActive ? 'active' : ''}`} onClick={() => setIsMenuOpen(false)}>Order List</NavLink>
                <NavLink to="/order-integration" className={({ isActive }) => `management-link ${isActive ? 'active' : ''}`} onClick={() => setIsMenuOpen(false)}>Order Integration</NavLink>
              </div>
            </div>

            {admin && <div className="management-nav">
              <button type="button" className={`nav-item management-toggle ${managementActive ? 'group-active' : ''}`} aria-expanded={managementOpen} aria-controls="management-submenu" onClick={() => setManagementOpen(value => !value)}>
                <span className="nav-icon-wrapper"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="7" r="4" /><path d="M2 21v-3a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3M17 3a4 4 0 0 1 0 8M22 21v-3a4 4 0 0 0-3-4" /></svg></span>
                <span className="nav-label">User Management</span>
                <svg className={`management-chevron ${managementOpen ? 'open' : ''}`} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 5 5 5-5 5" /></svg>
              </button>
              <div id="management-submenu" className="management-submenu" hidden={!managementOpen}>
                {['Users', 'Roles'].map(label => <NavLink key={label} to={`/${label.toLowerCase()}`} className={({ isActive }) => `management-link ${isActive ? 'active' : ''}`} onClick={() => setIsMenuOpen(false)}>{label}</NavLink>)}
              </div>
            </div>}
          </nav>
        </div>

        {/* User Profile Card & Logout */}
        <div className="sidebar-footer">
          <div className="user-profile-card">
            <div className="user-avatar-wrap">
              <div className="user-avatar-text">{initials}</div>
              <span className="user-presence-dot" />
            </div>
            <div className="user-details">
              <span className="user-name">{displayName}</span>
              <span className="user-role">{roleName}</span>
            </div>
            <button 
              type="button" 
              className="logout-action-btn" 
              title="ออกจากระบบ"
              onClick={onLogout}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </aside>
  );
}
