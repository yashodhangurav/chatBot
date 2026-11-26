import { Router } from 'express';
import {
  changePassword,
  deleteAccount,
  getProfile,
  updateProfile,
} from '../controllers/users.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth, generalApiLimiter);

router.get('/profile', getProfile);
router.patch('/profile', updateProfile);
router.patch('/password', changePassword);
router.delete('/account', deleteAccount);

export default router;
