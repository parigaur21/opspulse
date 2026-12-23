import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

/**
 * Builds the Express app without starting a server or connecting to the
 * database, so tests can import it and drive it with Supertest.
 */
export function createApp() {
  const app = express();

  // Behind Vercel's proxy the real client IP is in X-Forwarded-For; trusting one
  // hop lets the login rate limiter count requests per user, not per proxy.
  if (process.env.VERCEL) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.clientOrigins }));
  app.use(express.json({ limit: '100kb' }));
  if (env.nodeEnv === 'development') app.use(morgan('dev'));

  app.use('/api', apiRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
