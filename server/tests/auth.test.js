import { describe, it, expect } from 'vitest';
import { api, createUser } from './helpers.js';
import { User } from '../src/models/User.js';

describe('Auth API', () => {
  it('registers a user, hashes the password and never returns it', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Pari', email: 'Pari@Example.com ', password: 'secret123' })
      .expect(201);

    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ name: 'Pari', email: 'pari@example.com', role: 'member' });
    expect(res.body.user.password).toBeUndefined();

    const stored = await User.findOne({ email: 'pari@example.com' }).select('+password');
    expect(stored.password).not.toBe('secret123');
    expect(stored.password).toMatch(/^\$2[aby]\$/); // bcrypt hash
  });

  it('rejects invalid registration input with field-level details', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'P', email: 'not-an-email', password: 'short' })
      .expect(400);

    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('returns 409 for a duplicate email', async () => {
    await createUser({ email: 'dup@test.dev' });
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Again', email: 'DUP@test.dev', password: 'Passw0rd!' })
      .expect(409);
    expect(res.body.error.message).toMatch(/already exists/);
  });

  it('logs in with correct credentials and rejects wrong ones with the same message', async () => {
    await createUser({ email: 'login@test.dev', password: 'Passw0rd!' });

    const ok = await api().post('/api/auth/login').send({ email: 'login@test.dev', password: 'Passw0rd!' }).expect(200);
    expect(ok.body.token).toBeTypeOf('string');

    const wrongPw = await api().post('/api/auth/login').send({ email: 'login@test.dev', password: 'nope1234' }).expect(401);
    const noUser = await api().post('/api/auth/login').send({ email: 'ghost@test.dev', password: 'nope1234' }).expect(401);
    expect(wrongPw.body.error.message).toBe(noUser.body.error.message);
  });

  it('protects /me: 401 without a token, 401 with a bad token, 200 with a valid one', async () => {
    const { auth, user } = await createUser();
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set('Authorization', 'Bearer garbage').expect(401);
    const res = await api().get('/api/auth/me').set('Authorization', auth).expect(200);
    expect(res.body.user._id).toBe(user._id);
  });

  it('returns 400 for malformed JSON and 404 for unknown routes', async () => {
    await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":').expect(400);
    const res = await api().get('/api/does-not-exist').expect(404);
    expect(res.body.error.message).toMatch(/Route not found/);
  });
});
