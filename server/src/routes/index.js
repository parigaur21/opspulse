import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import serviceRoutes from './service.routes.js';
import incidentRoutes from './incident.routes.js';
import { getStats } from '../controllers/stats.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Liveness/readiness probe - useful for Docker/Kubernetes health checks.
router.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', db: dbUp ? 'up' : 'down' });
});

router.use('/auth', authRoutes);
router.use('/services', serviceRoutes);
router.use('/incidents', incidentRoutes);
router.get('/stats', requireAuth, getStats);

export default router;
