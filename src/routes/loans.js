import { Router } from 'express';
import { loanController } from '../controllers/loanController.js';
import { loanService } from '../services/loanService.js';

export function loanRoutes(db, { clock, eventBus } = {}) {
  const router = Router();
  const controller = loanController(loanService(db, { clock, eventBus }));
  router.get('/', controller.index);
  router.get('/new', controller.new);
  router.get('/batch', controller.newBatch);
  router.post('/batch', controller.borrowBatch);
  router.get('/slips/:id', controller.slip);
  router.get('/overdue', controller.overdue);
  router.get('/return', controller.findReturn);
  router.post('/', controller.borrow);
  router.get('/:id/return', controller.confirmReturn);
  router.post('/:id/return', controller.returnLoan);
  router.get('/:id/renew', controller.confirmRenew);
  router.post('/:id/renew', controller.renewLoan);
  router.get('/:id/events', controller.events);
  return router;
}

export function readerHistory(db, { clock, eventBus } = {}) {
  return loanController(loanService(db, { clock, eventBus })).readerHistory;
}
