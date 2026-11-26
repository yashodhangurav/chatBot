import { Router } from 'express';
import {
  clearAllConversations,
  createConversation,
  createMessage,
  deleteConversation,
  getConversationById,
  getMessages,
  listConversations,
  lockConversation,
  relockConversation,
  removeConversationLock,
  shareConversation,
  unlockConversation,
  unshareConversation,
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
router.post('/:id/share', shareConversation);
router.delete('/:id/share', unshareConversation);
router.post('/:id/lock', lockConversation);
router.post('/:id/unlock', unlockConversation);
router.post('/:id/relock', relockConversation);
router.post('/:id/lock/remove', removeConversationLock);
router.get('/:id/messages', getMessages);
router.post('/:id/messages', createMessage);

export default router;
