import { Router } from 'express';
import { bookController } from '../controllers/bookController.js';
import { bookCopyController } from '../controllers/bookCopyController.js';
import { bookService } from '../services/bookService.js';
import { bookCopyService } from '../services/bookCopyService.js';

export function bookRoutes(db, { clock } = {}) {
  const router = Router();
  const controller = bookController(bookService(db, { clock }));
  const copies = bookCopyController(bookCopyService(db, { clock }));
  router.get('/', controller.index);
  router.get('/new', controller.new);
  router.post('/', controller.create);
  router.get('/:id/edit', controller.edit);
  router.post('/:id', controller.update);
  router.get('/:id/archive', controller.confirmArchive);
  router.post('/:id/archive', controller.archive);
  router.get('/:id/copies', copies.index);
  router.get('/:id/copies/new', copies.new);
  router.post('/:id/copies', copies.create);
  router.get('/:id/copies/:copyId/edit', copies.edit);
  router.post('/:id/copies/:copyId', copies.update);
  router.get('/:id/copies/:copyId/archive', copies.confirmArchive);
  router.post('/:id/copies/:copyId/archive', copies.archive);
  return router;
}
