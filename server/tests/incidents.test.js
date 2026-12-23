import { describe, it, expect, vi } from 'vitest';
import { api, createUser, createService, createIncident } from './helpers.js';
import { Incident } from '../src/models/Incident.js';

describe('Incidents API', () => {
  it('creates an incident with a "created" timeline entry and populated relations', async () => {
    const { auth, user } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id, { severity: 'SEV1' });

    expect(inc).toMatchObject({ status: 'open', severity: 'SEV1', resolvedAt: null });
    expect(inc.service.name).toBe(svc.name);
    expect(inc.reporter._id).toBe(user._id);
    expect(inc.timeline).toHaveLength(1);
    expect(inc.timeline[0]).toMatchObject({ type: 'created' });
  });

  it('validates input and rejects unknown services', async () => {
    const { auth } = await createUser();
    const res = await api()
      .post('/api/incidents')
      .set('Authorization', auth)
      .send({ title: 'x', severity: 'SEV9', service: 'abc' })
      .expect(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(expect.arrayContaining(['title', 'severity', 'service']));

    await api()
      .post('/api/incidents')
      .set('Authorization', auth)
      .send({ title: 'Valid title here', severity: 'SEV2', service: '64b000000000000000000000' })
      .expect(400);
  });

  it('enforces the status workflow and records every transition', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id);
    const url = `/api/incidents/${inc._id}/status`;

    // open -> monitoring is not an allowed jump
    const bad = await api().patch(url).set('Authorization', auth).send({ status: 'monitoring' }).expect(400);
    expect(bad.body.error.message).toMatch(/Cannot move/);
    // same status is rejected
    await api().patch(url).set('Authorization', auth).send({ status: 'open' }).expect(400);

    await api().patch(url).set('Authorization', auth).send({ status: 'investigating', note: 'Looking' }).expect(200);
    const resolved = await api().patch(url).set('Authorization', auth).send({ status: 'resolved' }).expect(200);
    expect(resolved.body.incident.resolvedAt).toBeTruthy();

    // re-open clears resolvedAt
    const reopened = await api().patch(url).set('Authorization', auth).send({ status: 'investigating' }).expect(200);
    expect(reopened.body.incident.resolvedAt).toBeNull();
    const changes = reopened.body.incident.timeline.filter((t) => t.type === 'status_change');
    expect(changes.map((c) => `${c.from}->${c.to}`)).toEqual([
      'open->investigating',
      'investigating->resolved',
      'resolved->investigating',
    ]);
    expect(changes[0].message).toBe('Looking');
  });

  it('returns 409 when the status changes between the read and the write', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id);
    const url = `/api/incidents/${inc._id}/status`;

    // Simulate a concurrent request winning the race: the controller reads the
    // incident as "open", then another writer moves it to "investigating"
    // before this request saves.
    const originalFindById = Incident.findById.bind(Incident);
    const spy = vi.spyOn(Incident, 'findById').mockImplementationOnce(async (id) => {
      const stale = await originalFindById(id);
      await Incident.updateOne({ _id: id }, { status: 'investigating' });
      return stale;
    });

    try {
      const res = await api().patch(url).set('Authorization', auth).send({ status: 'resolved' }).expect(409);
      expect(res.body.error.message).toMatch(/changed by someone else/);
    } finally {
      spy.mockRestore();
    }

    // The losing request must not have written anything.
    const fresh = await Incident.findById(inc._id).lean();
    expect(fresh.status).toBe('investigating');
    expect(fresh.resolvedAt).toBeNull();
    expect(fresh.timeline.filter((t) => t.type === 'status_change')).toHaveLength(0);
  });

  it('lets only one of two simultaneous status changes succeed', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id);
    const url = `/api/incidents/${inc._id}/status`;

    const send = () => api().patch(url).set('Authorization', auth).send({ status: 'investigating' });
    const codes = (await Promise.all([send(), send()])).map((r) => r.status);
    // The loser gets 409 if it read the old status, or 400 ("already") if it saw the new one.
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    expect([400, 409]).toContain(codes.find((c) => c !== 200));

    const fresh = await Incident.findById(inc._id).lean();
    expect(fresh.timeline.filter((t) => t.type === 'status_change')).toHaveLength(1);
  });

  it('logs severity changes and comments on the timeline', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id, { severity: 'SEV3' });

    await api().patch(`/api/incidents/${inc._id}`).set('Authorization', auth).send({ severity: 'SEV1' }).expect(200);
    await api().post(`/api/incidents/${inc._id}/comments`).set('Authorization', auth).send({ message: '   ' }).expect(400);
    const res = await api()
      .post(`/api/incidents/${inc._id}/comments`)
      .set('Authorization', auth)
      .send({ message: 'Rolled back v2' })
      .expect(201);

    const types = res.body.incident.timeline.map((t) => t.type);
    expect(types).toEqual(['created', 'severity_change', 'comment']);
    expect(res.body.incident.timeline[2].author.name).toBeTypeOf('string');
  });

  it('filters, searches and paginates the list', async () => {
    const { auth } = await createUser();
    const a = await createService(auth);
    const b = await createService(auth);
    await createIncident(auth, a._id, { title: 'Disk full on worker', severity: 'SEV3' });
    await createIncident(auth, a._id, { title: 'Latency spike (p95)', severity: 'SEV1' });
    const resolvedOne = await createIncident(auth, b._id, { title: 'Cert expired on edge', severity: 'SEV2' });
    await api().patch(`/api/incidents/${resolvedOne._id}/status`).set('Authorization', auth).send({ status: 'resolved' });

    const get = (qs) => api().get(`/api/incidents?${qs}`).set('Authorization', auth).expect(200);

    expect((await get('status=active')).body.pagination.total).toBe(2);
    expect((await get('severity=SEV1')).body.incidents[0].title).toBe('Latency spike (p95)');
    expect((await get(`service=${b._id}`)).body.pagination.total).toBe(1);
    // special regex characters are matched literally
    expect((await get('q=(p95)')).body.pagination.total).toBe(1);
    expect((await get('q=.*')).body.pagination.total).toBe(0);

    const page = await get('limit=2&page=2&sort=oldest');
    expect(page.body.pagination).toMatchObject({ total: 3, totalPages: 2, page: 2 });
    expect(page.body.incidents).toHaveLength(1);
    expect(page.body.incidents[0].timeline).toBeUndefined();

    await api().get('/api/incidents?limit=500').set('Authorization', auth).expect(400);
  });

  it('only lets the reporter or an admin delete an incident', async () => {
    const reporter = await createUser();
    const other = await createUser();
    const svc = await createService(reporter.auth);
    const inc = await createIncident(reporter.auth, svc._id);

    await api().delete(`/api/incidents/${inc._id}`).set('Authorization', other.auth).expect(403);
    await api().delete(`/api/incidents/${inc._id}`).set('Authorization', reporter.auth).expect(204);
    expect(await Incident.countDocuments()).toBe(0);
    await api().get(`/api/incidents/${inc._id}`).set('Authorization', reporter.auth).expect(404);
  });
});
