import { Router } from 'express';
import authRoutes from './auth.routes.js';
import conversationsRoutes from './conversations.routes.js';
import usersRoutes from './users.routes.js';
import aiRoutes from './ai.routes.js';
import healthRoutes from './health.routes.js';

const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/conversations', conversationsRoutes);
apiRouter.use('/users', usersRoutes);
apiRouter.use('/', aiRoutes);

export default apiRouter;
