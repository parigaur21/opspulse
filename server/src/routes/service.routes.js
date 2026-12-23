import { Router } from 'express';
import * as ctrl from '../controllers/service.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createServiceSchema, updateServiceSchema } from '../validators/service.validators.js';

const router = Router();
router.use(requireAuth);

router.get('/', ctrl.listServices);
router.post('/', validate({ body: createServiceSchema }), ctrl.createService);
router.get('/:id', validate({ params: idParams }), ctrl.getService);
router.patch('/:id', validate({ params: idParams, body: updateServiceSchema }), ctrl.updateService);
router.delete('/:id', validate({ params: idParams }), ctrl.deleteService);

export default router;
