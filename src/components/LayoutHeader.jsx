import EnvironmentBadge from './EnvironmentBadge';

export default function LayoutHeader({ profile, pageMeta, managementActive, isMenuOpen, onOpenMenu }) {
  const { displayName, initials, roleName } = profile;
  return (
        <header className="app-header">
          <div className="header-left">
            <button type="button" className="mobile-menu-btn" aria-label="เปิดเมนู" aria-expanded={isMenuOpen} onClick={onOpenMenu}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            <span className="header-page-icon" aria-hidden="true">
              {managementActive ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
                </svg>
              )}
            </span>
            <div className="header-breadcrumbs">
              <span className="crumb-app">{pageMeta.section}</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-current">{pageMeta.title}</span>
            </div>
          </div>
          <div className="header-right">
            <EnvironmentBadge />
            <span className="current-date">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="calendar-icon">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              {new Date().toLocaleDateString('en-GB', { 
                weekday: 'short', 
                day: 'numeric', 
                month: 'short', 
                year: 'numeric' 
              })}
            </span>
            <div className="header-user" aria-label={`Signed in as ${displayName}`}>
              <span className="header-user-avatar">{initials}</span>
              <span className="header-user-copy">
                <strong>{displayName}</strong>
                <small>{roleName}</small>
              </span>
            </div>
          </div>
        </header>
  );
}
