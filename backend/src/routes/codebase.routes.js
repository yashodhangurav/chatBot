import { Router } from 'express';
import {
  cancelCodebaseProjectJob,
  connectGithubRepo,
  deleteCodebaseProject,
  getCodebaseFiles,
  getCodebaseProject,
  getCodebaseStatus,
  listCodebaseProjects,
  streamCodebaseChat,
  triggerCodebaseReindex,
  uploadCodebaseZip,
} from '../controllers/codebase.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { aiGenerationLimiter, generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/upload', generalApiLimiter, uploadCodebaseZip);
router.post('/github', generalApiLimiter, connectGithubRepo);
router.get('/projects', generalApiLimiter, listCodebaseProjects);
router.get('/projects/:projectId', generalApiLimiter, getCodebaseProject);
router.get('/projects/:projectId/files', generalApiLimiter, getCodebaseFiles);
router.get('/projects/:projectId/status', generalApiLimiter, getCodebaseStatus);
router.post('/projects/:projectId/index', generalApiLimiter, triggerCodebaseReindex);
router.post('/projects/:projectId/cancel', generalApiLimiter, cancelCodebaseProjectJob);
router.post('/projects/:projectId/chat', aiGenerationLimiter, streamCodebaseChat);
router.delete('/projects/:projectId', generalApiLimiter, deleteCodebaseProject);

export default router;
