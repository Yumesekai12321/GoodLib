import { timingSafeEqual } from 'node:crypto';
import session from 'express-session';
import { authRoutes } from '../routes/auth.js';
import { authService } from '../services/authService.js';
import { SqliteSessionStore } from '../services/sqliteSessionStore.js';
import { DomainError } from '../utils/errors.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
const tokenPattern = /^[0-9a-f]{64}$/;
const sessionCookie = 'goodlib.sid';
const sessionLifetime = 8 * 60 * 60 * 1_000;

function matchesToken(provided, expected) {
  return (
    typeof provided === 'string' &&
    typeof expected === 'string' &&
    tokenPattern.test(provided) &&
    tokenPattern.test(expected) &&
    timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(expected, 'hex'))
  );
}

export function createAuth(db, { sessionSecret, secureCookies = false } = {}) {
  if (typeof sessionSecret !== 'string' || sessionSecret.trim().length < 32)
    throw new Error('SESSION_SECRET must be a random secret with at least 32 characters.');

  const service = authService(db);
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' };
  const sessions = session({
    name: sessionCookie,
    secret: sessionSecret,
    store: new SqliteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookieOptions, maxAge: sessionLifetime },
  });

  const csrf = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.locals.currentUser = service.currentUser(req.session.userId);
    res.locals.csrfToken = req.session.csrfToken;
    if (!safeMethods.has(req.method)) {
      if (!matchesToken(req.body?._csrf, res.locals.csrfToken))
        return next(new DomainError('Mã xác thực biểu mẫu không hợp lệ. Hãy tải lại trang.', 403));
      delete req.body._csrf;
    }
    next();
  };

  const requireRoles =
    (...roles) =>
    (req, res, next) => {
      const { currentUser } = res.locals;
      if (!currentUser && safeMethods.has(req.method)) return res.redirect('/login');
      if (!currentUser || !roles.includes(currentUser.role))
        return next(new DomainError('Bạn không có quyền truy cập.', 403));
      next();
    };

  return {
    session: sessions,
    csrf,
    requireRoles,
    routes: authRoutes(service, sessionCookie, cookieOptions),
  };
}
