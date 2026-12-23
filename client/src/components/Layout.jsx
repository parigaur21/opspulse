import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../hooks/useTheme';
import { Icon } from './Icon';

const NAV = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/incidents', label: 'Incidents', icon: 'alert' },
  { to: '/services', label: 'Services', icon: 'server' },
];

export function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12h4l3-7 4 14 3-7h6" />
      </svg>
    </span>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const initials = (user?.name ?? '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand">
          <Logo /> <span>OpsPulse</span>
        </NavLink>

        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <Icon name={n.icon} /> <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>

        <Link to="/incidents?new=1" className="btn btn-primary sidebar-cta">
          <Icon name="plus" size={16} /> <span>Report incident</span>
        </Link>

        <div className="sidebar-foot">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggle}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>

          <div className="user-card">
            <span className="avatar" aria-hidden="true">{initials}</span>
            <span className="user-meta">
              <strong className="truncate" title={user?.email}>{user?.name}</strong>
              <span className="muted small">{user?.role === 'admin' ? 'Admin' : 'Member'}</span>
            </span>
            <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>

      <main className="container">
        <Outlet />
      </main>
    </div>
  );
}
