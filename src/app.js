import express from 'express';
import path from 'node:path';
import { projectRoot } from './config/paths.js';
import { bookRoutes } from './routes/books.js';
import { readerRoutes } from './routes/readers.js';
import { loanRoutes, readerHistory } from './routes/loans.js';
import { readerPortalRoutes } from './routes/readerPortal.js';
import { reservationRoutes } from './routes/reservations.js';
import { settingsRoutes } from './routes/settings.js';
import { statisticsRoutes } from './routes/statistics.js';
import { userRoutes } from './routes/users.js';
import { createAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createDomainEventBus } from './events/domainEventBus.js';
import {
  createCirculationActivityObserver,
  registerCirculationObservers,
} from './events/circulationObservers.js';

export function createApp(
  db,
  {
    auth = true,
    sessionSecret,
    secureCookies = false,
    trustLoopbackProxy = false,
    clock,
    eventBus = createDomainEventBus({ clock }),
  } = {},
) {
  const app = express();
  const activityObserver = createCirculationActivityObserver();
  registerCirculationObservers(eventBus, activityObserver);
  app.locals.domainEventBus = eventBus;
  app.locals.activityObserver = activityObserver;
  app.disable('x-powered-by');
  if (trustLoopbackProxy) app.set('trust proxy', 'loopback');
  app.set('view engine', 'ejs');
  app.set('views', path.join(projectRoot, 'src/views'));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'self'",
    );
    res.locals.flash = null;
    res.locals.currentUser = null;
    res.locals.currentPath = req.path;
    if (
      req.method === 'POST' &&
      req.headers.origin &&
      req.headers.origin !== `${req.protocol}://${req.get('host')}`
    )
      return res.status(403).render('errors/error', {
        pageTitle: 'Lỗi 403',
        status: 403,
        message: 'Yêu cầu không cùng nguồn.',
      });
    next();
  });
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));
  app.use(express.static(path.join(projectRoot, 'src/public')));
  if (auth) {
    const security = createAuth(db, { sessionSecret, secureCookies });
    app.use(security.session, security.csrf, security.routes);
    app.use(readerPortalRoutes(db, security.requireRoles('READER'), { clock, eventBus }));
    app.use('/settings', security.requireRoles('ADMIN'), settingsRoutes(db, { clock }));
    app.use('/users', security.requireRoles('ADMIN'), userRoutes(db, { clock }));
    app.use(security.requireRoles('ADMIN', 'LIBRARIAN'));
  } else {
    app.use('/settings', settingsRoutes(db, { clock }));
    app.use('/users', userRoutes(db, { clock }));
  }
  app.get('/', (req, res) => res.redirect('/books'));
  app.use('/books', bookRoutes(db, { clock }));
  app.get('/readers/:id/loans', readerHistory(db, { clock, eventBus }));
  app.use('/readers', readerRoutes(db, { clock }));
  app.use('/loans', loanRoutes(db, { clock, eventBus }));
  app.use('/reservations', reservationRoutes(db, { clock, eventBus }));
  app.use('/statistics', statisticsRoutes(db, { clock }));
  app.use((req, res) =>
    res.status(404).render('errors/error', {
      pageTitle: 'Không tìm thấy',
      status: 404,
      message: 'Trang bạn tìm không tồn tại.',
    }),
  );
  app.use(errorHandler);
  return app;
}
