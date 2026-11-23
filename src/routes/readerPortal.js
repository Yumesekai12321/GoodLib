import { Router } from 'express';
import { readerPortalController } from '../controllers/readerPortalController.js';
import { bookService } from '../services/bookService.js';

export function readerPortalRoutes(db, requireReader) {
  const router = Router();
  const controller = readerPortalController(bookService(db));
  router.get('/catalog', requireReader, controller.catalog);
  return router;
}
