import { z } from 'zod';
import { INCIDENT_STATUSES, SEVERITIES } from '../utils/constants.js';
import { objectId } from './common.js';

export const createIncidentSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120),
  description: z.string().trim().max(5000).optional().default(''),
  severity: z.enum(SEVERITIES, { message: `Severity must be one of ${SEVERITIES.join(', ')}` }),
  service: objectId,
});

export const updateIncidentSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().max(5000),
    severity: z.enum(SEVERITIES),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

export const changeStatusSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
  note: z.string().trim().max(2000).optional(),
});

export const commentSchema = z.object({
  message: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});

export const listIncidentsQuery = z.object({
  status: z.enum([...INCIDENT_STATUSES, 'active']).optional(), // "active" = anything not resolved
  severity: z.enum(SEVERITIES).optional(),
  service: objectId.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(['newest', 'oldest', 'severity']).default('newest'),
});
