import { Router } from 'express';
import {
  forgotPassword,
  login,
  logout,
  me,
  register,
  resetPassword,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  forgotPasswordLimiter,
  loginIpLimiter,
  registerLimiter,
  resetPasswordLimiter,
} from '../middleware/rateLimit.middleware.js';

const router = Router();

router.post('/register', registerLimiter, register);
router.post('/login', loginIpLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/reset-password', resetPasswordLimiter, resetPassword);

export default router;
