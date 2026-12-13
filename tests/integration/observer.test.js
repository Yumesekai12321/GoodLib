import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixture } from '../fixtures/database.js';
import { formFields } from '../fixtures/form-fields.js';
import { createDomainEventBus } from '../../src/events/domainEventBus.js';
import {
  createCirculationActivityObserver,
  registerCirculationObservers,
} from '../../src/events/circulationObservers.js';
import { loanService } from '../../src/services/loanService.js';
import { reservationService } from '../../src/services/reservationService.js';
import { createApp } from '../../src/app.js';

const fixedClock = () => new Date('2026-11-25T10:00:00.000Z');

test('OBS-01: DomainEventBus notifies exact and wildcard observers and supports unsubscribe', () => {
  const bus = createDomainEventBus({ clock: fixedClock });
  const receivedExact = [];
  const receivedWildcard = [];

  const unsubExact = bus.subscribe('loan.borrowed', (event) => receivedExact.push(event));
  const unsubAll = bus.subscribeAll((event) => receivedWildcard.push(event));

  assert.equal(bus.listenerCount('loan.borrowed'), 1);
  assert.equal(bus.listenerCount('*'), 1);
  assert.equal(bus.listenerCount(), 2);

  bus.publish('loan.borrowed', { loanId: 1 });
  unsubExact();
  bus.publish('loan.borrowed', { loanId: 2 });
  unsubAll();
  bus.publish('loan.borrowed', { loanId: 3 });

  assert.equal(receivedExact.length, 1);
  assert.equal(receivedExact[0].occurredAt, '2026-11-25T10:00:00.000Z');
  assert.equal(receivedWildcard.length, 2);
  assert.equal(bus.listenerCount(), 0);
});

test('OBS-02: post-commit observers track circulation and reservation lifecycle without firing on rollback', (t) => {
  const { db, create } = fixture(t);
  const bus = createDomainEventBus({ clock: fixedClock });
  const observer = createCirculationActivityObserver();
  registerCirculationObservers(bus, observer);

  const bookId = create({ code: 'OBSBOOK', total_quantity: '2' });
  const now = fixedClock().toISOString();
  const readerId = Number(
    db
      .prepare(
        'INSERT INTO readers(code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('OBSRD', 'Bạn đọc Observer', 'bạn đọc observer', now, now).lastInsertRowid,
  );

  const loans = loanService(db, { clock: fixedClock, eventBus: bus });
  const reservations = reservationService(db, { clock: fixedClock, eventBus: bus });

  const borrowed = loans.borrow({ readerId, bookId, operationId: 'op-obs-1' });
  // Idempotent retry must not publish duplicate events.
  const retried = loans.borrow({ readerId, bookId, operationId: 'op-obs-1' });
  assert.equal(retried.id, borrowed.id);

  loans.renewLoan({ loanId: borrowed.id });
  loans.returnLoan({ loanId: borrowed.id });

  // Double return rolls back before publishing.
  assert.throws(() => loans.returnLoan({ loanId: borrowed.id }));

  const hold = reservations.reserve({ readerId, bookId });
  reservations.confirm({ reservationId: hold.id });

  const secondHold = reservations.reserve({ readerId, bookId });
  reservations.cancelByReader({ reservationId: secondHold.id, readerId });

  const thirdHold = reservations.reserve({ readerId, bookId });
  reservations.reject({ reservationId: thirdHold.id });

  assert.deepEqual(observer.counts(), {
    'loan.borrowed': 2,
    'loan.renewed': 1,
    'loan.returned': 1,
    'reservation.created': 3,
    'reservation.confirmed': 1,
    'reservation.cancelled': 1,
    'reservation.rejected': 1,
  });
  assert.equal(observer.recent(1)[0].type, 'reservation.rejected');
});

test('OBS-03: HTTP routes emit committed events to createApp activityObserver', async (t) => {
  const { db, create } = fixture(t);
  const bookId = create({ code: 'OBSHTTP', total_quantity: '1' });
  const now = fixedClock().toISOString();
  const readerId = Number(
    db
      .prepare(
        'INSERT INTO readers(code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('OBSHT1', 'Độc giả HTTP', 'độc giả http', now, now).lastInsertRowid,
  );

  const app = createApp(db, { auth: false, clock: fixedClock });
  const firstForm = await request(app).get('/loans/new').expect(200);
  await request(app)
    .post('/loans')
    .type('form')
    .send({
      readerId,
      bookId,
      ...formFields(firstForm.text, 'checkoutPreview', 'operationId'),
    })
    .expect(303);
  const secondForm = await request(app).get('/loans/new').expect(200);
  await request(app)
    .post('/loans')
    .type('form')
    .send({
      readerId,
      bookId,
      ...formFields(secondForm.text, 'checkoutPreview', 'operationId'),
    })
    .expect(409);

  assert.deepEqual(app.locals.activityObserver.counts(), { 'loan.borrowed': 1 });
});
