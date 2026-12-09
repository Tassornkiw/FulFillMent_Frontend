import './PageHeader.css';

const iconPaths = {
  orders: <><path d="M6 3 3 7v13h18V7l-3-4Z" /><path d="M3 7h18M8 11a4 4 0 0 0 8 0" /></>,
  integration: <><path d="M20 7H5m10-4 5 4-5 4M4 17h15m-10-4-5 4 5 4" /></>,
  roles: <><path d='M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7l-9-4Z' /><path d='m8 12 3 3 5-6' /></>,
  users: <><circle cx="9" cy="7" r="4" /><path d="M2 21v-3a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3M17 3a4 4 0 0 1 0 8M22 21v-3a4 4 0 0 0-3-4" /></>,
};

export default function PageHeader({ title, description, icon = 'orders' }) {
  return (
    <header className="workspace-page-heading">
      <span className="workspace-page-heading-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[icon] || iconPaths.orders}</svg>
      </span>
      <div className="workspace-page-heading-copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </header>
  );
}

