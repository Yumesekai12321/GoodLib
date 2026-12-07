import { Router } from 'express';
import { readerController } from '../controllers/readerController.js';
import { readerService } from '../services/readerService.js';

export function readerRoutes(db, { clock } = {}) {
  const router = Router();
  const controller = readerController(readerService(db, { clock }));
  router.get('/', controller.index);
  router.get('/new', controller.new);
  router.post('/', controller.create);
  router.get('/:id/edit', controller.edit);
  router.post('/:id', controller.update);
  router.get('/:id/archive', controller.confirmArchive);
  router.post('/:id/archive', controller.archive);
  return router;
}
