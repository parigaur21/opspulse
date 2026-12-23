import { Incident } from '../models/Incident.js';

/**
 * Maps the worst active incident severity on a service to a health status,
 * the same way public status pages do.
 */
export function healthFromSeverity(worstSeverity) {
  switch (worstSeverity) {
    case 'SEV1':
      return 'major_outage';
    case 'SEV2':
      return 'partial_outage';
    case 'SEV3':
    case 'SEV4':
      return 'degraded';
    default:
      return 'operational';
  }
}

/**
 * Returns a Map of serviceId -> { activeIncidents, worstSeverity } for every
 * service that currently has unresolved incidents. Done in one aggregation
 * instead of one query per service (avoids the N+1 query problem).
 *
 * Severity labels sort alphabetically in priority order (SEV1 < SEV2 ...),
 * so $min gives the most severe one.
 */
export async function getActiveIncidentSummary() {
  const rows = await Incident.aggregate([
    { $match: { status: { $ne: 'resolved' } } },
    { $group: { _id: '$service', activeIncidents: { $sum: 1 }, worstSeverity: { $min: '$severity' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

export function withHealth(service, summary) {
  const info = summary.get(String(service._id));
  return {
    ...service,
    activeIncidents: info?.activeIncidents ?? 0,
    health: healthFromSeverity(info?.worstSeverity),
  };
}

const HEALTH_RANK = { major_outage: 0, partial_outage: 1, degraded: 2, operational: 3 };

/** Worst health first, then alphabetical - what an on-call engineer wants to see. */
export function byHealthThenName(a, b) {
  return HEALTH_RANK[a.health] - HEALTH_RANK[b.health] || a.name.localeCompare(b.name);
}
