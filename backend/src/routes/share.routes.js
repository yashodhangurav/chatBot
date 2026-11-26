import { Router } from 'express';
import {
  getSharedAttachmentContent,
  getSharedConversation,
} from '../controllers/conversations.controller.js';
import { generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(generalApiLimiter);

router.get('/:token', getSharedConversation);
router.get('/:token/attachments/:attachmentId', getSharedAttachmentContent);

export default router;
