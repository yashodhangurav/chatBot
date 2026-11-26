import { Router } from 'express';
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '../controllers/projects.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { generalApiLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(requireAuth, generalApiLimiter);

router.get('/', listProjects);
router.post('/', createProject);
router.patch('/:id', updateProject);
router.delete('/:id', deleteProject);

export default router;
