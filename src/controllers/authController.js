import { randomBytes } from 'node:crypto';
import { DomainError } from '../utils/errors.js';

const loginSessionLifetime = 15 * 60 * 1_000;
const createToken = () => randomBytes(32).toString('hex');
const landingPath = (user) => (user.role === 'READER' ? '/catalog' : '/books');

function loginForm(res, { status = 200, username = '', message = null } = {}) {
  return res.status(status).render('auth/login', { pageTitle: 'Đăng nhập', username, message });
}

export function authController(authService, sessionCookie, cookieOptions) {
  return {
    home(req, res) {
      const { currentUser } = res.locals;
      return res.redirect(currentUser ? landingPath(currentUser) : '/login');
    },
    form(req, res) {
      if (res.locals.currentUser) return res.redirect(landingPath(res.locals.currentUser));
      if (!req.session.csrfToken) {
        req.session.cookie.maxAge = loginSessionLifetime;
        req.session.csrfToken = createToken();
      }
      res.locals.csrfToken = req.session.csrfToken;
      return loginForm(res);
    },
    async login(req, res, next) {
      if (res.locals.currentUser) return res.redirect(303, landingPath(res.locals.currentUser));
      const result = await authService.login(req.ip, req.body);
      const username = typeof req.body.username === 'string' ? req.body.username.slice(0, 64) : '';
      if (result.retryAfter) {
        res.set('Retry-After', String(result.retryAfter));
        return loginForm(res, {
          status: 429,
          username,
          message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.',
        });
      }
      if (!result.user) {
        return loginForm(res, {
          status: 401,
          username,
          message: 'Tên đăng nhập hoặc mật khẩu không đúng.',
        });
      }
      req.session.regenerate((error) => {
        if (error) return next(error);
        req.session.userId = result.user.id;
        req.session.csrfToken = createToken();
        req.session.save((error) =>
          error ? next(error) : res.redirect(303, landingPath(result.user)),
        );
      });
    },
    logout(req, res, next) {
      if (req.session.userId === undefined)
        return next(new DomainError('Bạn cần đăng nhập trước.', 403));
      req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie(sessionCookie, cookieOptions);
        res.redirect(303, '/login');
      });
    },
  };
}
