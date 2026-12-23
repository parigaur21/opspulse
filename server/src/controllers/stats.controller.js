import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { INCIDENT_STATUSES, SEVERITIES } from '../utils/constants.js';
import { byHealthThenName, getActiveIncidentSummary, withHealth } from '../services/health.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Dashboard numbers, all computed in MongoDB with a single $facet
 * aggregation so the dashboard needs one round trip to the database.
 */
export async function getStats(_req, res) {
  const since = new Date(Date.now() - 30 * DAY_MS);

  const [[facets], services, summary] = await Promise.all([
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
        },
      },
    ]),
    Service.find().sort({ name: 1 }).collation({ locale: 'en' }).lean(),
    getActiveIncidentSummary(),
  ]);

  // Fill in zeros so the client always gets every key.
  const toCounts = (rows, keys) =>
    Object.fromEntries(keys.map((k) => [k, rows.find((r) => r._id === k)?.count ?? 0]));

  const byStatus = toCounts(facets.byStatus, INCIDENT_STATUSES);
  const activeBySeverity = toCounts(facets.activeBySeverity, SEVERITIES);
  const mttr = facets.mttr[0];

  const recent = await Incident.find()
    .sort({ createdAt: -1 })
    .limit(5)
    .select('title severity status createdAt service')
    .populate('service', 'name')
    .lean();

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
    recent,
  });
}
