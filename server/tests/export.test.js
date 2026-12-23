import { describe, it, expect } from 'vitest';
import { api, createUser, createService, createIncident } from './helpers.js';
import { csvCell } from '../src/controllers/incident.controller.js';

describe('csvCell', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe('');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@cmd')).toBe("'@cmd");
  });
});

describe('GET /api/incidents/export', () => {
  it('requires authentication', async () => {
    await api().get('/api/incidents/export').expect(401);
  });

  it('returns the filtered incidents as a CSV download', async () => {
    const { auth } = await createUser();
    const svc = await createService(auth, { name: 'Payments' });
    await createIncident(auth, svc._id, { title: 'Card payments failing', severity: 'SEV1' });
    await createIncident(auth, svc._id, { title: 'Slow receipts page', severity: 'SEV4' });

    const res = await api().get('/api/incidents/export?severity=SEV1').set('Authorization', auth).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="opspulse-incidents-.*\.csv"/);

    const lines = res.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toBe('id,title,severity,status,service,reporter,created_at,resolved_at,minutes_to_resolve');
    expect(lines).toHaveLength(2); // header + the one SEV1 incident
    expect(lines[1]).toContain('Card payments failing,SEV1,open,Payments');
  });

  it('rejects invalid filters', async () => {
    const { auth } = await createUser();
    await api().get('/api/incidents/export?severity=SEV9').set('Authorization', auth).expect(400);
  });
});
