import { describe, it, expect } from 'vitest';
import { api, createUser, createService, createIncident } from './helpers.js';
import { Incident } from '../src/models/Incident.js';
import { lastDays } from '../src/controllers/stats.controller.js';

describe('Stats API', () => {
  it('returns zeroed stats for an empty database', async () => {
    const { auth } = await createUser();
    const res = await api().get('/api/stats').set('Authorization', auth).expect(200);
    expect(res.body.totals).toEqual({ incidents: 0, active: 0, services: 0 });
    expect(res.body.activeBySeverity).toEqual({ SEV1: 0, SEV2: 0, SEV3: 0, SEV4: 0 });
    expect(res.body.mttrMinutes).toBeNull();
  });

  it('sorts services worst-health first', async () => {
    const { auth } = await createUser();
    await createService(auth, { name: 'Alpha' });
    const zulu = await createService(auth, { name: 'Zulu' });
    await createIncident(auth, zulu._id, { severity: 'SEV1' });
    const res = await api().get('/api/stats').set('Authorization', auth).expect(200);
    expect(res.body.services.map((s) => s.name)).toEqual(['Zulu', 'Alpha']);
  });

  it('counts active incidents by severity and computes MTTR', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    await createIncident(auth, svc._id, { severity: 'SEV1' });
    await createIncident(auth, svc._id, { severity: 'SEV2' });
    const done = await createIncident(auth, svc._id, { severity: 'SEV2' });
    await api().patch(`/api/incidents/${done._id}/status`).set('Authorization', auth).send({ status: 'resolved' });

    // Make the resolved incident take exactly 90 minutes.
    const resolvedAt = new Date();
    await Incident.collection.updateOne(
      { _id: (await Incident.findById(done._id))._id },
      { $set: { createdAt: new Date(resolvedAt - 90 * 60000), resolvedAt } }
    );

    const res = await api().get('/api/stats').set('Authorization', auth).expect(200);
    expect(res.body.totals).toEqual({ incidents: 3, active: 2, services: 1 });
    expect(res.body.activeBySeverity).toMatchObject({ SEV1: 1, SEV2: 1 });
    expect(res.body.byStatus.resolved).toBe(1);
    expect(res.body.mttrMinutes).toBe(90);
    expect(res.body.services[0].health).toBe('major_outage');
    expect(res.body.recent).toHaveLength(3);
  });

  it('returns a 14-day trend of opened and resolved incidents', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    await createIncident(auth, svc._id);
    const done = await createIncident(auth, svc._id);
    await api().patch(`/api/incidents/${done._id}/status`).set('Authorization', auth).send({ status: 'resolved' });

    const res = await api().get('/api/stats').set('Authorization', auth).expect(200);
    expect(res.body.trend).toHaveLength(14);
    const today = res.body.trend.at(-1);
    expect(today).toEqual({ date: new Date().toISOString().slice(0, 10), opened: 2, resolved: 1 });
    expect(res.body.trend.slice(0, -1).every((d) => d.opened === 0 && d.resolved === 0)).toBe(true);
  });

  it('lastDays lists consecutive UTC dates, oldest first', () => {
    expect(lastDays(3, new Date('2026-03-01T10:00:00Z'))).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
});
