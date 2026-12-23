import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { INCIDENT_STATUSES, SEVERITIES } from '../utils/constants.js';
import { byHealthThenName, getActiveIncidentSummary, withHealth } from '../services/health.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 14;

/** 'YYYY-MM-DD' (UTC) for each of the last `days` days, oldest first. */
export function lastDays(days, now = new Date()) {
  return Array.from({ length: days }, (_, i) =>
    new Date(now.getTime() - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10)
  );
}

const perDay = (field) => [
  { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${field}` } }, count: { $sum: 1 } } },
];

/**
 * Dashboard numbers. Four independent queries run in parallel:
 * - one $facet aggregation over incidents (counts by status, active counts
 *   by severity, MTTR over the last 30 days, and opened/resolved per day
 *   for the last 14 days),
 * - all services,
 * - the active-incident summary per service (used for health),
 * - the 5 most recent incidents (populate adds a follow-up query for
 *   their service names).
 */
export async function getStats(_req, res) {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const days = lastDays(TREND_DAYS);
  const trendStart = new Date(`${days[0]}T00:00:00.000Z`);

  const [[facets], services, summary, recent] = await Promise.all([
    Incident.aggregate([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          activeBySeverity: [
            { $match: { status: { $ne: 'resolved' } } },
            { $group: { _id: '$severity', count: { $sum: 1 } } },
          ],
          mttr: [
            { $match: { status: 'resolved', resolvedAt: { $gte: since } } },
            { $group: { _id: null, avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } }, count: { $sum: 1 } } },
          ],
          openedPerDay: [{ $match: { createdAt: { $gte: trendStart } } }, ...perDay('createdAt')],
          resolvedPerDay: [{ $match: { resolvedAt: { $gte: trendStart } } }, ...perDay('resolvedAt')],
        },
      },
    ]),
    Service.find().sort({ name: 1 }).collation({ locale: 'en' }).lean(),
    getActiveIncidentSummary(),
    Incident.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .select('title severity status createdAt service')
      .populate('service', 'name')
      .lean(),
  ]);

  // Fill in zeros so the client always gets every key.
  const toCounts = (rows, keys) =>
    Object.fromEntries(keys.map((k) => [k, rows.find((r) => r._id === k)?.count ?? 0]));

  const byStatus = toCounts(facets.byStatus, INCIDENT_STATUSES);
  const activeBySeverity = toCounts(facets.activeBySeverity, SEVERITIES);
  const mttr = facets.mttr[0];
  const countOn = (rows, day) => rows.find((r) => r._id === day)?.count ?? 0;
  const trend = days.map((date) => ({
    date,
    opened: countOn(facets.openedPerDay, date),
    resolved: countOn(facets.resolvedPerDay, date),
  }));

  res.json({
    totals: {
      incidents: Object.values(byStatus).reduce((a, b) => a + b, 0),
      active: Object.values(activeBySeverity).reduce((a, b) => a + b, 0),
      services: services.length,
    },
    byStatus,
    activeBySeverity,
    mttrMinutes: mttr ? Math.round(mttr.avgMs / 60000) : null,
    resolvedLast30Days: mttr?.count ?? 0,
    services: services.map((s) => withHealth(s, summary)).sort(byHealthThenName),
    trend,
    recent,
  });
}
