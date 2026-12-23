import { Router } from 'express';
import * as ctrl from '../controllers/incident.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import {
  createIncidentSchema,
  updateIncidentSchema,
  changeStatusSchema,
  commentSchema,
  listIncidentsQuery,
} from '../validators/incident.validators.js';

const router = Router();
router.use(requireAuth);

router.get('/', validate({ query: listIncidentsQuery }), ctrl.listIncidents);
// Must be registered before '/:id', otherwise "export" would be read as an id.
router.get('/export', validate({ query: listIncidentsQuery }), ctrl.exportIncidents);
router.post('/', validate({ body: createIncidentSchema }), ctrl.createIncident);
router.get('/:id', validate({ params: idParams }), ctrl.getIncident);
router.patch('/:id', validate({ params: idParams, body: updateIncidentSchema }), ctrl.updateIncident);
router.delete('/:id', validate({ params: idParams }), ctrl.deleteIncident);
router.patch('/:id/status', validate({ params: idParams, body: changeStatusSchema }), ctrl.changeStatus);
router.post('/:id/comments', validate({ params: idParams, body: commentSchema }), ctrl.addComment);

export default router;
