import { Router } from 'express';
import { policyController } from '../controllers/policyController.js';
import { policyService } from '../services/policyService.js';

export function settingsRoutes(db, { clock } = {}) {
  const router = Router();
  const controller = policyController(policyService(db, { clock }));
  router.get('/', controller.edit);
  router.post('/', controller.update);
  return router;
}
