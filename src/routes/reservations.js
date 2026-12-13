import { Router } from 'express';
import { reservationController } from '../controllers/reservationController.js';
import { reservationService } from '../services/reservationService.js';

export function reservationRoutes(db, { clock, eventBus } = {}) {
  const router = Router();
  const controller = reservationController(reservationService(db, { clock, eventBus }));
  router.get('/', controller.index);
  router.get('/:id/confirm', controller.confirmPage);
  router.post('/:id/confirm', controller.confirm);
  router.post('/:id/reject', controller.reject);
  return router;
}
