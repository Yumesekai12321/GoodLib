import { Router } from 'express';
import { authController } from '../controllers/authController.js';

export function authRoutes(service, sessionCookie, cookieOptions) {
  const router = Router();
  const controller = authController(service, sessionCookie, cookieOptions);
  router.get('/', controller.home);
  router.get('/login', controller.form);
  router.post('/login', controller.login);
  router.post('/logout', controller.logout);
  return router;
}
