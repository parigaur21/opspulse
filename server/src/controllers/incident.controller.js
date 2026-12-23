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

export async function listIncidents(req, res) {
  const { status, severity, service, q, page, limit, sort } = req.valid.query;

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

  const sortBy = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    severity: { severity: 1, createdAt: -1 },
  }[sort];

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
