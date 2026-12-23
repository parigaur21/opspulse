/**
 * Vercel serverless entry point.
 *
 * Vercel runs this file for every /api/* request (see vercel.json). The same
 * Express app used locally is reused as the request handler, so the API code
 * is identical in development and production. The MongoDB connection is
 * cached between invocations (see connectOnce in server/src/config/db.js).
 */
import { createApp } from '../server/src/app.js';
import { env } from '../server/src/config/env.js';
import { connectOnce } from '../server/src/config/db.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await connectOnce(env.mongoUri);
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { message: 'Database is unavailable, please try again shortly' } }));
  }
  return app(req, res);
}
