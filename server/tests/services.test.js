import { describe, it, expect } from 'vitest';
import { api, createUser, createService, createIncident } from './helpers.js';

describe('Services API', () => {
  it('creates a service with defaults and lists it as operational', async () => {
    const { auth } = await createUser();
    const res = await api()
      .post('/api/services')
      .set('Authorization', auth)
      .send({ name: '  Billing  ', ownerTeam: 'Payments' })
      .expect(201);
    expect(res.body.service).toMatchObject({ name: 'Billing', tier: 'medium', health: 'operational' });

    const list = await api().get('/api/services').set('Authorization', auth).expect(200);
    expect(list.body.services).toHaveLength(1);
  });

  it('enforces case-insensitive unique names', async () => {
    const { auth } = await createUser();
    await createService(auth, { name: 'Gateway' });
    await api().post('/api/services').set('Authorization', auth).send({ name: 'gateway', ownerTeam: 'X' }).expect(409);
  });

  it('derives health from the worst active incident', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    await createIncident(auth, svc._id, { severity: 'SEV3' });
    const sev1 = await createIncident(auth, svc._id, { severity: 'SEV1' });

    let res = await api().get(`/api/services/${svc._id}`).set('Authorization', auth).expect(200);
    expect(res.body.service).toMatchObject({ health: 'major_outage', activeIncidents: 2 });

    await api().patch(`/api/incidents/${sev1._id}/status`).set('Authorization', auth).send({ status: 'resolved' }).expect(200);
    res = await api().get(`/api/services/${svc._id}`).set('Authorization', auth).expect(200);
    expect(res.body.service).toMatchObject({ health: 'degraded', activeIncidents: 1 });
  });

  it('only lets the creator or an admin modify a service', async () => {
    const owner = await createUser();
    const other = await createUser();
    const admin = await createUser({ role: 'admin' });
    const svc = await createService(owner.auth);

    await api().patch(`/api/services/${svc._id}`).set('Authorization', other.auth).send({ tier: 'low' }).expect(403);
    await api().patch(`/api/services/${svc._id}`).set('Authorization', admin.auth).send({ tier: 'low' }).expect(200);
    await api().patch(`/api/services/${svc._id}`).set('Authorization', owner.auth).send({}).expect(400);
  });

  it('blocks deleting a service with active incidents', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth);
    const inc = await createIncident(auth, svc._id);

    await api().delete(`/api/services/${svc._id}`).set('Authorization', auth).expect(409);
    await api().patch(`/api/incidents/${inc._id}/status`).set('Authorization', auth).send({ status: 'resolved' }).expect(200);
    await api().delete(`/api/services/${svc._id}`).set('Authorization', auth).expect(204);
    await api().get(`/api/services/${svc._id}`).set('Authorization', auth).expect(404);
  });

  it('rejects malformed ids with 400', async () => {
    const { auth } = await createUser();
    await api().get('/api/services/not-an-id').set('Authorization', auth).expect(400);
  });
});

describe('Services API - duplicate name details', () => {
  it('returns a field-level error for duplicate names so the UI can highlight the field', async () => {
    const { auth } = await createUser();
    await createService(auth, { name: 'Edge' });
    const res = await api().post('/api/services').set('Authorization', auth).send({ name: 'EDGE', ownerTeam: 'Net' }).expect(409);
    expect(res.body.error.details).toEqual([{ field: 'name', message: expect.stringMatching(/already exists/) }]);
  });
});
