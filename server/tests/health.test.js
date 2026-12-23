import { describe, it, expect } from 'vitest';
import { healthFromSeverity } from '../src/services/health.service.js';
import { STATUS_TRANSITIONS, INCIDENT_STATUSES } from '../src/utils/constants.js';
import { api } from './helpers.js';

describe('unit: health + workflow rules', () => {
  it('maps severities to health states', () => {
    expect(healthFromSeverity('SEV1')).toBe('major_outage');
    expect(healthFromSeverity('SEV2')).toBe('partial_outage');
    expect(healthFromSeverity('SEV4')).toBe('degraded');
    expect(healthFromSeverity(undefined)).toBe('operational');
  });

  it('every status has transitions that point to valid statuses', () => {
    for (const status of INCIDENT_STATUSES) {
      expect(STATUS_TRANSITIONS[status].length).toBeGreaterThan(0);
      for (const next of STATUS_TRANSITIONS[status]) expect(INCIDENT_STATUSES).toContain(next);
    }
  });

  it('GET /api/health reports database status', async () => {
    const res = await api().get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });
});
