export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];
export const STATUSES = ['open', 'investigating', 'identified', 'monitoring', 'resolved'];
export const TIERS = ['critical', 'high', 'medium', 'low'];

// Mirrors the server's state machine so the UI only offers valid next steps.
// The server is still the source of truth and re-validates every change.
export const STATUS_TRANSITIONS = {
  open: ['investigating', 'identified', 'resolved'],
  investigating: ['identified', 'monitoring', 'resolved'],
  identified: ['investigating', 'monitoring', 'resolved'],
  monitoring: ['investigating', 'identified', 'resolved'],
  resolved: ['investigating'],
};

export const SEVERITY_LABELS = {
  SEV1: 'Critical',
  SEV2: 'Major',
  SEV3: 'Minor',
  SEV4: 'Low',
};

export const HEALTH_LABELS = {
  operational: 'Operational',
  degraded: 'Degraded',
  partial_outage: 'Partial outage',
  major_outage: 'Major outage',
};

export const capitalize = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

export function formatDuration(minutes) {
  if (minutes == null) return '—';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h < 24) return m ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

export function timeAgo(date, now = Date.now()) {
  const minutes = Math.round((now - new Date(date).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  return `${formatDuration(minutes)} ago`;
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** "2026-12-09" -> "Dec 9". The API's trend days are UTC dates, so format them in UTC. */
export function shortDate(isoDay) {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
