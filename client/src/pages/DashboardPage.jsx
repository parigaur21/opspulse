import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { statsApi } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useNow } from '../hooks/useNow';
import { ErrorBanner, Spinner, EmptyState } from '../components/Feedback';
import { HealthBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import { SeverityDonut, TrendChart } from '../components/Charts';
import { Icon } from '../components/Icon';
import { formatDuration, timeAgo } from '../utils/format';

const REFRESH_MS = 30000;

function StatCard({ label, value, sub, tone, icon }) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <div className="stat-body">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
        {sub && <span className="stat-sub">{sub}</span>}
      </div>
      <span className="stat-icon">
        <Icon name={icon} size={20} />
      </span>
    </div>
  );
}

export function DashboardPage() {
  // fetchedAt is stamped when the response arrives, for the "updated …" label.
  const { data, error, loading, reload } = useFetch(
    () => statsApi.get().then((stats) => ({ ...stats, fetchedAt: Date.now() })),
    []
  );
  const now = useNow(5000);

  // Auto-refresh while the tab is visible, and refresh as soon as the user comes back to it.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const id = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [reload]);

  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErrorBanner message={error} onRetry={reload} />;

  const { totals, activeBySeverity, mttrMinutes, resolvedLast30Days, services, recent, trend, fetchedAt } = data;
  const unhealthy = services.filter((s) => s.health !== 'operational').length;
  const allGood = totals.active === 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">A live view of incidents and service health.</p>
        </div>
      </div>

      {error && <ErrorBanner message={`Couldn't refresh: ${error}`} onRetry={reload} />}

      <section className={`status-hero ${allGood ? 'ok' : 'alert'}`} aria-live="polite">
        <span className="hero-icon">
          <Icon name={allGood ? 'check' : 'alert'} size={24} />
        </span>
        <div className="hero-text">
          <strong>{allGood ? 'All systems operational' : `${totals.active} active incident${totals.active === 1 ? '' : 's'}`}</strong>
          <span>
            {allGood
              ? `${totals.services} service${totals.services === 1 ? '' : 's'} monitored, nothing open right now.`
              : `${unhealthy} of ${totals.services} services affected${activeBySeverity.SEV1 ? `, ${activeBySeverity.SEV1} critical` : ''}.`}
          </span>
        </div>
        <div className="hero-live">
          <span className="live-dot" aria-hidden="true" />
          <span>Live · updated {timeAgo(fetchedAt, now)}</span>
          <button type="button" className={`btn btn-sm ${loading ? 'spinning' : ''}`} onClick={reload} disabled={loading} aria-label="Refresh now">
            <Icon name="refresh" size={14} />
          </button>
        </div>
      </section>

      <section className="stats-grid">
        <StatCard label="Active incidents" value={totals.active} tone={totals.active ? 'danger' : 'ok'} icon="alert" />
        <StatCard label="Critical (SEV1)" value={activeBySeverity.SEV1} tone={activeBySeverity.SEV1 ? 'danger' : 'violet'} icon="flame" />
        <StatCard label="Mean time to resolve" value={formatDuration(mttrMinutes)} sub={`${resolvedLast30Days} resolved in last 30 days`} tone="info" icon="clock" />
        <StatCard label="Services monitored" value={totals.services} sub={`${unhealthy} not operational`} tone={unhealthy ? 'danger' : 'ok'} icon="server" />
      </section>

      <div className="grid-3-1">
        <section className="card">
          <div className="card-head">
            <h2>Incidents, last 14 days</h2>
            <div className="chart-legend">
              <span><i style={{ background: 'var(--primary)' }} />Opened</span>
              <span><i style={{ background: 'var(--success)' }} />Resolved</span>
            </div>
          </div>
          <TrendChart trend={trend} />
        </section>

        <section className="card">
          <h2>Active by severity</h2>
          <SeverityDonut counts={activeBySeverity} />
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Service health</h2>
            <Link to="/services" className="small">All services</Link>
          </div>
          {services.length === 0 ? (
            <EmptyState title="No services yet" action={<Link to="/services" className="btn btn-sm">Add a service</Link>} />
          ) : (
            <ul className="health-list">
              {services.map((s) => (
                <li key={s._id}>
                  <Link to={`/incidents?service=${s._id}&status=active`}>{s.name}</Link>
                  <span className="muted small">{s.activeIncidents ? `${s.activeIncidents} active` : ''}</span>
                  <HealthBadge health={s.health} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Recently reported</h2>
            <Link to="/incidents" className="small">All incidents</Link>
          </div>
          {recent.length === 0 ? (
            <p className="muted">No incidents reported yet.</p>
          ) : (
            <ul className="recent-list">
              {recent.map((i) => (
                <li key={i._id}>
                  <SeverityBadge severity={i.severity} />
                  <Link to={`/incidents/${i._id}`} className="truncate">{i.title}</Link>
                  <StatusBadge status={i.status} />
                  <span className="muted small nowrap">{timeAgo(i.createdAt, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
