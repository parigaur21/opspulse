/**
 * Fills the database with realistic demo data.
 * Usage: npm run seed      (WARNING: wipes users, services and incidents first)
 */
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';

const minutesAgo = (m) => new Date(Date.now() - m * 60 * 1000);

async function seed() {
  await connectDB(env.mongoUri);
  await Promise.all([User.deleteMany({}), Service.deleteMany({}), Incident.deleteMany({})]);
  await Promise.all([User.syncIndexes(), Service.syncIndexes(), Incident.syncIndexes()]);

  const [admin, demo] = await User.create([
    { name: 'Asha Admin', email: 'admin@opspulse.dev', password: 'Admin1234', role: 'admin' },
    { name: 'Dev Demo', email: 'demo@opspulse.dev', password: 'Demo1234' },
  ]);

  const services = await Service.create([
    { name: 'Checkout API', ownerTeam: 'Payments', tier: 'critical', description: 'Handles carts, orders and payment capture.', createdBy: admin._id },
    { name: 'Auth Service', ownerTeam: 'Identity', tier: 'critical', description: 'Login, sessions and tokens.', createdBy: admin._id },
    { name: 'Search', ownerTeam: 'Discovery', tier: 'high', description: 'Product search backed by Elasticsearch.', createdBy: demo._id },
    { name: 'Notifications', ownerTeam: 'Platform', tier: 'medium', description: 'Email, SMS and push delivery.', createdBy: demo._id },
    { name: 'Analytics Pipeline', ownerTeam: 'Data', tier: 'low', description: 'Nightly ETL into the warehouse.', createdBy: admin._id },
  ]);
  const [checkout, auth, search, notifications, analytics] = services;

  const make = ({ title, description, severity, service, reporter, status, startedMin, steps = [] }) => {
    const createdAt = minutesAgo(startedMin);
    const timeline = [{ type: 'created', message: `Incident reported as ${severity}`, author: reporter._id, createdAt }];
    let current = 'open';
    let resolvedAt = null;
    for (const s of steps) {
      const at = minutesAgo(s.minAgo);
      if (s.to) {
        timeline.push({ type: 'status_change', from: current, to: s.to, message: s.note, author: s.by._id, createdAt: at });
        current = s.to;
        if (s.to === 'resolved') resolvedAt = at;
      } else {
        timeline.push({ type: 'comment', message: s.note, author: s.by._id, createdAt: at });
      }
    }
    return { title, description, severity, service: service._id, reporter: reporter._id, status: status ?? current, resolvedAt, timeline, createdAt };
  };

  await Incident.insertMany([
    make({
      title: 'Payment capture failing for card transactions',
      description: 'Error rate on POST /orders/:id/capture jumped to 38% after the 14:05 deploy.',
      severity: 'SEV1', service: checkout, reporter: demo, startedMin: 42,
      steps: [
        { to: 'investigating', by: admin, minAgo: 38, note: 'Paging Payments on-call.' },
        { by: demo, minAgo: 30, note: 'Gateway returns 502 for ~40% of requests. Rollback candidate: v2.14.0.' },
        { to: 'identified', by: admin, minAgo: 20, note: 'Connection pool exhausted after config change. Rolling back.' },
      ],
    }),
    make({
      title: 'Elevated search latency (p95 > 2s)',
      description: 'Search p95 latency is 4x the usual baseline in eu-west.',
      severity: 'SEV3', service: search, reporter: demo, startedMin: 95,
      steps: [{ to: 'investigating', by: demo, minAgo: 80, note: 'One ES node is hot; checking shard balance.' }],
    }),
    make({
      title: 'Push notifications delayed by up to 10 minutes',
      severity: 'SEV4', service: notifications, reporter: admin, startedMin: 15,
    }),
    make({
      title: 'Login outage - token signing key rotated incorrectly',
      description: 'All logins returned 500 for 25 minutes.',
      severity: 'SEV1', service: auth, reporter: admin, startedMin: 60 * 26,
      steps: [
        { to: 'investigating', by: admin, minAgo: 60 * 26 - 3 },
        { to: 'identified', by: demo, minAgo: 60 * 26 - 12, note: 'New key not distributed to all pods.' },
        { to: 'monitoring', by: demo, minAgo: 60 * 26 - 20, note: 'Key redeployed, error rate back to 0.' },
        { to: 'resolved', by: admin, minAgo: 60 * 26 - 45, note: 'Stable for 25 min. Postmortem scheduled.' },
      ],
    }),
    make({
      title: 'Nightly ETL job failed - warehouse 1 day stale',
      severity: 'SEV3', service: analytics, reporter: demo, startedMin: 60 * 72,
      steps: [
        { to: 'investigating', by: demo, minAgo: 60 * 72 - 30 },
        { to: 'resolved', by: demo, minAgo: 60 * 72 - 180, note: 'Disk full on worker; cleaned up and re-ran job.' },
      ],
    }),
    make({
      title: 'Checkout page 404 on promo-code endpoint',
      severity: 'SEV2', service: checkout, reporter: demo, startedMin: 60 * 24 * 6,
      steps: [
        { to: 'identified', by: admin, minAgo: 60 * 24 * 6 - 10, note: 'Route removed by mistake in refactor.' },
        { to: 'resolved', by: admin, minAgo: 60 * 24 * 6 - 50, note: 'Hotfix deployed.' },
      ],
    }),
  ]);

  console.log('Seed complete.');
  console.log('  admin@opspulse.dev / Admin1234 (admin)');
  console.log('  demo@opspulse.dev  / Demo1234  (member)');
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
