import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function loadEnvironment() {
  const envPath = path.resolve(__dirname, '../../.env');
  dotenv.config({ path: envPath });
}

loadEnvironment();

export const envConfig = {
  get port() {
    const parsed = Number(process.env.PORT || '5000');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 5000;
  },
  get nodeEnv() {
    return (process.env.NODE_ENV || 'development').trim();
  },
  get frontendUrl() {
    return (process.env.FRONTEND_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
  },
  get appUrl() {
    return (process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000')
      .trim()
      .replace(/\/+$/, '');
  },
  getAllowedOrigins() {
    const origins = new Set([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      `http://localhost:${this.port}`,
      `http://127.0.0.1:${this.port}`,
    ]);

    for (const candidate of [process.env.FRONTEND_URL, process.env.APP_URL]) {
      if (candidate) {
        try {
          origins.add(new URL(candidate.trim()).origin);
        } catch {
          // Ignore malformed URL entries
        }
      }
    }

    return origins;
  },
};
