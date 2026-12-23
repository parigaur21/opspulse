import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { ApiError } from '../utils/ApiError.js';
import { STATUS_TRANSITIONS } from '../utils/constants.js';

const USER_FIELDS = 'name email';

/** Loads an incident with everything the detail page needs. */
function findIncidentWithRelations(id) {
  return Incident.findById(id)
    .populate('service', 'name tier ownerTeam')
    .populate('reporter', USER_FIELDS)
    .populate('timeline.author', USER_FIELDS);
}

async function loadOr404(id) {
  const incident = await Incident.findById(id);
  if (!incident) throw ApiError.notFound('Incident not found');
  return incident;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Builds the MongoDB filter shared by the list and the CSV export. */
function buildFilter({ status, severity, service, q }) {
  const filter = {};
  if (status === 'active') filter.status = { $ne: 'resolved' };
  else if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (service) filter.service = service;
  if (q) {
    // User input is escaped so it is matched literally (prevents ReDoS / regex injection).
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { description: rx }];
  }
  return filter;
}

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  severity: { severity: 1, createdAt: -1 },
};

export async function listIncidents(req, res) {
  const { page, limit, sort } = req.valid.query;
  const filter = buildFilter(req.valid.query);

  const sortBy = SORTS[sort];

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-timeline') // timeline can be large; the list view does not need it
      .populate('service', 'name tier')
      .populate('reporter', USER_FIELDS)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  res.json({
    incidents: items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export const EXPORT_LIMIT = 5000;

/**
 * Makes a value safe for one CSV cell: quotes it if needed, and prefixes
 * values starting with = + - @ so spreadsheet apps don't run them as formulas
 * (CSV/formula injection).
 */
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Same filters as the list, but returns every match (up to EXPORT_LIMIT) as a CSV file. */
export async function exportIncidents(req, res) {
  const incidents = await Incident.find(buildFilter(req.valid.query))
    .sort(SORTS[req.valid.query.sort])
    .limit(EXPORT_LIMIT)
    .select('-timeline')
    .populate('service', 'name')
    .populate('reporter', 'name')
    .lean();

  const header = ['id', 'title', 'severity', 'status', 'service', 'reporter', 'created_at', 'resolved_at', 'minutes_to_resolve'];
  const rows = incidents.map((i) => [
    i._id,
    i.title,
    i.severity,
    i.status,
    i.service?.name,
    i.reporter?.name,
    i.createdAt?.toISOString(),
    i.resolvedAt?.toISOString(),
    i.resolvedAt ? Math.round((i.resolvedAt - i.createdAt) / 60000) : '',
  ]);
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');

  const stamp = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="opspulse-incidents-${stamp}.csv"`);
  res.send(`\uFEFF${csv}\r\n`); // BOM so Excel reads UTF-8 correctly
}

export async function getIncident(req, res) {
  const incident = await findIncidentWithRelations(req.valid.params.id);
  if (!incident) throw ApiError.notFound('Incident not found');
  res.json({ incident });
}

export async function createIncident(req, res) {
  const { title, description, severity, service } = req.valid.body;

  const serviceExists = await Service.exists({ _id: service });
  if (!serviceExists) throw ApiError.badRequest('Validation failed', [{ field: 'service', message: 'Service does not exist' }]);

  const created = await Incident.create({
    title,
    description,
    severity,
    service,
    reporter: req.user._id,
    timeline: [{ type: 'created', message: `Incident reported as ${severity}`, author: req.user._id }],
  });

  const incident = await findIncidentWithRelations(created._id);
  res.status(201).json({ incident });
}

export async function updateIncident(req, res) {
  const incident = await loadOr404(req.valid.params.id);
  const { severity, ...rest } = req.valid.body;

  if (severity && severity !== incident.severity) {
    incident.timeline.push({
      type: 'severity_change',
      from: incident.severity,
      to: severity,
      author: req.user._id,
    });
    incident.severity = severity;
  }
  Object.assign(incident, rest);
  await incident.save();

  res.json({ incident: await findIncidentWithRelations(incident._id) });
}

export async function changeStatus(req, res) {
  const incident = await loadOr404(req.valid.params.id);
  const { status, note } = req.valid.body;

  if (status === incident.status) {
    throw ApiError.badRequest(`Incident is already "${status}"`);
  }
  const allowed = STATUS_TRANSITIONS[incident.status];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(
      `Cannot move an incident from "${incident.status}" to "${status}". Allowed: ${allowed.join(', ')}`
    );
  }

  // Conditional update: only applies if the status is still the one we validated
  // against, so two concurrent requests cannot both transition from the same state.
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, status: incident.status },
    {
      $set: { status, resolvedAt: status === 'resolved' ? new Date() : null },
      $push: {
        timeline: { type: 'status_change', from: incident.status, to: status, message: note, author: req.user._id },
      },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) {
    throw ApiError.conflict('Incident status was changed by someone else. Reload and try again.');
  }

  res.json({ incident: await findIncidentWithRelations(incident._id) });
}

export async function addComment(req, res) {
  const incident = await loadOr404(req.valid.params.id);
  incident.timeline.push({ type: 'comment', message: req.valid.body.message, author: req.user._id });
  await incident.save();
  res.status(201).json({ incident: await findIncidentWithRelations(incident._id) });
}

export async function deleteIncident(req, res) {
  const incident = await loadOr404(req.valid.params.id);
  const isReporter = String(incident.reporter) === String(req.user._id);
  if (!isReporter && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the reporter or an admin can delete an incident');
  }
  await incident.deleteOne();
  res.status(204).end();
}
