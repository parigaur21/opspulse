import mongoose from 'mongoose';
import { INCIDENT_STATUSES, SEVERITIES } from '../utils/constants.js';

/**
 * Timeline entries are an append-only audit log of everything that happened
 * to an incident: creation, status changes, severity changes and comments.
 */
const timelineEntrySchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['created', 'status_change', 'severity_change', 'comment'], required: true },
    message: { type: String, trim: true, maxlength: 2000 },
    from: String,
    to: String,
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 5000, default: '' },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'open' },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    resolvedAt: { type: Date, default: null },
    timeline: [timelineEntrySchema],
  },
  { timestamps: true }
);

// Supports the most common list queries: filter by status/severity/service, newest first.
incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ service: 1, status: 1 });

export const Incident = mongoose.model('Incident', incidentSchema);
