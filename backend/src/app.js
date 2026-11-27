import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { envConfig } from './config/env.js';
import { verifyCsrfOrigin } from './middleware/csrf.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import apiRouter from './routes/index.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: envConfig.nodeEnv === 'production' ? undefined : false,
      hsts: envConfig.nodeEnv === 'production',
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }
        const allowed = envConfig.getAllowedOrigins();
        if (allowed.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy: origin "${origin}" is not allowed.`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      exposedHeaders: [
        'X-AI-Provider',
        'X-AI-Model',
        'X-Conversation-Id',
        'X-User-Message-Id',
        'X-Codebase-Project-Id',
        'X-Codebase-Search-Mode',
        'X-Codebase-Citations',
        'Retry-After',
      ],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(verifyCsrfOrigin);

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
