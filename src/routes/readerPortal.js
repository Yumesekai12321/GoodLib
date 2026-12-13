import { Router } from 'express';
import { readerPortalController } from '../controllers/readerPortalController.js';
import { bookService } from '../services/bookService.js';
import { loanService } from '../services/loanService.js';
import { reservationService } from '../services/reservationService.js';

export function readerPortalRoutes(db, requireReader, { clock, eventBus } = {}) {
  const router = Router();
  const controller = readerPortalController(
    bookService(db, { clock }),
    loanService(db, { clock, eventBus }),
    reservationService(db, { clock, eventBus }),
  );
  router.get('/catalog', requireReader, controller.catalog);
  router.post('/catalog/:id/reserve', requireReader, controller.reserve);
  router.get('/my-reservations', requireReader, controller.reservations);
  router.post('/my-reservations/:id/cancel', requireReader, controller.cancelReservation);
  router.get('/my-loans', requireReader, controller.history);
  return router;
}
