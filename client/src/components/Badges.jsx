import { capitalize, HEALTH_LABELS, SEVERITY_LABELS } from '../utils/format';

export function SeverityBadge({ severity, showLabel = false }) {
  return (
    <span className={`badge sev sev-${severity?.toLowerCase()}`} title={SEVERITY_LABELS[severity]}>
      {severity}
      {showLabel && ` · ${SEVERITY_LABELS[severity]}`}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge status status-${status}`}>{capitalize(status)}</span>;
}

export function HealthBadge({ health }) {
  return (
    <span className={`health health-${health}`}>
      <span className="dot" aria-hidden="true" />
      {HEALTH_LABELS[health] ?? health}
    </span>
  );
}
