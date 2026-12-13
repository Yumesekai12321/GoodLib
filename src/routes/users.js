import { Router } from 'express';
import { userController } from '../controllers/userController.js';
import { userService } from '../services/userService.js';

export function userRoutes(db, { clock } = {}) {
  const router = Router();
  const controller = userController(userService(db, { clock }));
  router.get('/', controller.index);
  router.get('/new', controller.newForm);
  router.post('/', controller.create);
  router.post('/:id/status', controller.toggleStatus);
  return router;
}
