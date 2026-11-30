import { Router } from 'express';
import { readerPortalController } from '../controllers/readerPortalController.js';
import { bookService } from '../services/bookService.js';
import { loanService } from '../services/loanService.js';

export function readerPortalRoutes(db, requireReader, { clock } = {}) {
  const router = Router();
  const controller = readerPortalController(bookService(db), loanService(db, { clock }));
  router.get('/catalog', requireReader, controller.catalog);
  router.get('/my-loans', requireReader, controller.history);
  return router;
}
