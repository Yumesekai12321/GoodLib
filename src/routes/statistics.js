import { Router } from 'express';
import { statisticsController } from '../controllers/statisticsController.js';
import { statisticsService } from '../services/statisticsService.js';

export function statisticsRoutes(db, { clock } = {}) {
  const router = Router();
  const controller = statisticsController(statisticsService(db, { clock }));
  router.get('/', controller.index);
  return router;
}
