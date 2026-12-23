import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';
import { ApiError } from '../utils/ApiError.js';
import { getActiveIncidentSummary, withHealth } from '../services/health.service.js';

function assertCanModify(user, service) {
  const isOwner = String(service.createdBy) === String(user._id);
  if (!isOwner && user.role !== 'admin') {
    throw ApiError.forbidden('Only the creator of this service or an admin can change it');
  }
}

export async function listServices(_req, res) {
  const [services, summary] = await Promise.all([
    Service.find().sort({ name: 1 }).collation({ locale: 'en' }).lean(),
    getActiveIncidentSummary(),
  ]);
  res.json({ services: services.map((s) => withHealth(s, summary)) });
}

export async function getService(req, res) {
  const service = await Service.findById(req.valid.params.id).lean();
  if (!service) throw ApiError.notFound('Service not found');
  const summary = await getActiveIncidentSummary();
  res.json({ service: withHealth(service, summary) });
}

export async function createService(req, res) {
  const service = await Service.create({ ...req.valid.body, createdBy: req.user._id });
  res.status(201).json({ service: { ...service.toObject(), activeIncidents: 0, health: 'operational' } });
}

export async function updateService(req, res) {
  const service = await Service.findById(req.valid.params.id);
  if (!service) throw ApiError.notFound('Service not found');
  assertCanModify(req.user, service);

  Object.assign(service, req.valid.body);
  await service.save();
  res.json({ service });
}

export async function deleteService(req, res) {
  const service = await Service.findById(req.valid.params.id);
  if (!service) throw ApiError.notFound('Service not found');
  assertCanModify(req.user, service);

  // Protect data integrity: you cannot remove a service while it is on fire.
  const active = await Incident.countDocuments({ service: service._id, status: { $ne: 'resolved' } });
  if (active > 0) {
    throw ApiError.conflict(`Resolve the ${active} active incident(s) on this service before deleting it`);
  }

  await Incident.deleteMany({ service: service._id });
  await service.deleteOne();
  res.status(204).end();
}
