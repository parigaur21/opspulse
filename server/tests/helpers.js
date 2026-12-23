import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';

export const app = createApp();
export const api = () => request(app);

let counter = 0;

/** Registers a fresh user and returns { user, token, auth } where auth is the header value. */
export async function createUser(overrides = {}) {
  counter += 1;
  const body = { name: `User ${counter}`, email: `user${counter}@test.dev`, password: 'Passw0rd!', ...overrides };
  const res = await api().post('/api/auth/register').send(body).expect(201);
  if (overrides.role === 'admin') await User.updateOne({ _id: res.body.user._id }, { role: 'admin' });
  return { user: res.body.user, token: res.body.token, auth: `Bearer ${res.body.token}` };
}

export async function createService(auth, overrides = {}) {
  counter += 1;
  const res = await api()
    .post('/api/services')
    .set('Authorization', auth)
    .send({ name: `Service ${counter}`, ownerTeam: 'Platform', tier: 'high', ...overrides })
    .expect(201);
  return res.body.service;
}

export async function createIncident(auth, serviceId, overrides = {}) {
  const res = await api()
    .post('/api/incidents')
    .set('Authorization', auth)
    .send({ title: 'Database is on fire', severity: 'SEV2', service: serviceId, ...overrides })
    .expect(201);
  return res.body.incident;
}
