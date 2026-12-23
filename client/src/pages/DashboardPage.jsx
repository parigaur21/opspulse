import { Link } from 'react-router-dom';
import { statsApi } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { ErrorBanner, Spinner, EmptyState } from '../components/Feedback';
import { HealthBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import { formatDuration, SEVERITIES, SEVERITY_LABELS, timeAgo } from '../utils/format';

function StatCard({ label, value, sub, tone }) {
  return (
    <div className={`stat-card ${tone ? `stat-${tone}` : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

export function DashboardPage() {
  const { data, error, loading, reload } = useFetch(() => statsApi.get(), []);

  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErrorBanner message={error} onRetry={reload} />;

  const { totals, activeBySeverity, mttrMinutes, resolvedLast30Days, services, recent } = data;
  const maxSev = Math.max(1, ...Object.values(activeBySeverity));
  const unhealthy = services.filter((s) => s.health !== 'operational').length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">
            {totals.active === 0 ? 'All systems operational.' : `${totals.active} active incident(s) across ${unhealthy} service(s).`}
          </p>
        </div>
        <Link to="/incidents?new=1" className="btn btn-primary">
          + Report incident
        </Link>
      </div>

      <section className="stats-grid">
        <StatCard label="Active incidents" value={totals.active} tone={totals.active ? 'danger' : 'ok'} />
        <StatCard label="Critical (SEV1)" value={activeBySeverity.SEV1} tone={activeBySeverity.SEV1 ? 'danger' : undefined} />
        <StatCard label="Mean time to resolve" value={formatDuration(mttrMinutes)} sub={`${resolvedLast30Days} resolved in last 30 days`} />
        <StatCard label="Services monitored" value={totals.services} sub={`${unhealthy} not operational`} />
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Service health</h2>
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
          <h2>Active incidents by severity</h2>
          <div className="bars" role="list">
            {SEVERITIES.map((sev) => (
              <div className="bar-row" role="listitem" key={sev}>
                <span className="bar-label">
                  <SeverityBadge severity={sev} /> <span className="muted small">{SEVERITY_LABELS[sev]}</span>
                </span>
                <div className="bar-track" aria-hidden="true">
                  <div className={`bar-fill sev-bg-${sev.toLowerCase()}`} style={{ width: `${(activeBySeverity[sev] / maxSev) * 100}%` }} />
                </div>
                <span className="bar-value">{activeBySeverity[sev]}</span>
              </div>
            ))}
          </div>

          <h2 className="mt">Recently reported</h2>
          {recent.length === 0 ? (
            <p className="muted">No incidents reported yet.</p>
          ) : (
            <ul className="recent-list">
              {recent.map((i) => (
                <li key={i._id}>
                  <SeverityBadge severity={i.severity} />
                  <Link to={`/incidents/${i._id}`} className="truncate">{i.title}</Link>
                  <StatusBadge status={i.status} />
                  <span className="muted small nowrap">{timeAgo(i.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
