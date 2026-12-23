import { z } from 'zod';
import { SERVICE_TIERS } from '../utils/constants.js';

export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  description: z.string().trim().max(500).optional().default(''),
  ownerTeam: z.string().trim().min(1, 'Owner team is required').max(60),
  tier: z.enum(SERVICE_TIERS).optional().default('medium'),
});

// For updates every field is optional, but at least one must be sent.
export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(500),
    ownerTeam: z.string().trim().min(1).max(60),
    tier: z.enum(SERVICE_TIERS),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');
