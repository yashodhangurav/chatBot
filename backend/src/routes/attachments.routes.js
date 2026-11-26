import { Router } from 'express';
import {
  getAttachmentContent,
  uploadAttachments,
} from '../controllers/attachments.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth, generalApiLimiter);

router.post('/', uploadAttachments);
router.get('/:id/content', getAttachmentContent);

export default router;
