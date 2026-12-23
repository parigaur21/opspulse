// Single source of truth for enums shared by models, validators and stats.

export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export const INCIDENT_STATUSES = ['open', 'investigating', 'identified', 'monitoring', 'resolved'];

/**
 * Allowed incident status transitions (a small state machine).
 * An incident can move forward through the workflow, skip ahead to
 * "resolved" at any time, step back if a fix didn't work, and a resolved
 * incident can be re-opened into "investigating".
 */
export const STATUS_TRANSITIONS = {
  open: ['investigating', 'identified', 'resolved'],
  investigating: ['identified', 'monitoring', 'resolved'],
  identified: ['investigating', 'monitoring', 'resolved'],
  monitoring: ['investigating', 'identified', 'resolved'],
  resolved: ['investigating'],
};

export const SERVICE_TIERS = ['critical', 'high', 'medium', 'low'];

export const ROLES = ['member', 'admin'];
