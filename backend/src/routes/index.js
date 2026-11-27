import { Router } from 'express';
import authRoutes from './auth.routes.js';
import attachmentsRoutes from './attachments.routes.js';
import conversationsRoutes from './conversations.routes.js';
import projectsRoutes from './projects.routes.js';
import codebaseRoutes from './codebase.routes.js';
import shareRoutes from './share.routes.js';
import usersRoutes from './users.routes.js';
import aiRoutes from './ai.routes.js';
import healthRoutes from './health.routes.js';

const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/attachments', attachmentsRoutes);
apiRouter.use('/conversations', conversationsRoutes);
apiRouter.use('/projects', projectsRoutes);
apiRouter.use('/codebase', codebaseRoutes);
apiRouter.use('/share', shareRoutes);
apiRouter.use('/users', usersRoutes);
apiRouter.use('/', aiRoutes);

export default apiRouter;
