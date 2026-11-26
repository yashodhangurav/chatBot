import { Router } from 'express';
import {
  clearAllConversations,
  createConversation,
  createMessage,
  deleteConversation,
  getConversationById,
  getMessages,
  listConversations,
  updateConversation,
} from '../controllers/conversations.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth, generalApiLimiter);

router.get('/', listConversations);
router.post('/', createConversation);
router.delete('/', clearAllConversations);
router.get('/:id', getConversationById);
router.patch('/:id', updateConversation);
router.delete('/:id', deleteConversation);
router.get('/:id/messages', getMessages);
router.post('/:id/messages', createMessage);

export default router;
