import { Router } from 'express';
import {
  approveAgent,
  getWorkspace,
  listModels,
  streamAgent,
  streamChat,
} from '../controllers/chat.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { aiGenerationLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/chat', aiGenerationLimiter, streamChat);
router.post('/agent', aiGenerationLimiter, streamAgent);
router.post('/agent/approve', aiGenerationLimiter, approveAgent);
router.get('/models', listModels);
router.get('/workspace', getWorkspace);

export default router;
