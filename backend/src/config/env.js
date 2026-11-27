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
  get embeddingProvider() {
    return (process.env.EMBEDDING_PROVIDER || 'ollama').trim().toLowerCase();
  },
  get embeddingModel() {
    return (process.env.EMBEDDING_MODEL || 'nomic-embed-text').trim();
  },
  get embeddingBatchSize() {
    const val = Number(process.env.EMBEDDING_BATCH_SIZE || '15');
    return Number.isFinite(val) ? Math.min(Math.max(Math.trunc(val), 1), 64) : 15;
  },
  get embeddingConcurrency() {
    const val = Number(process.env.EMBEDDING_CONCURRENCY || '1');
    return Number.isFinite(val) ? Math.min(Math.max(Math.trunc(val), 1), 3) : 1;
  },
  get embeddingTimeoutMs() {
    const val = Number(process.env.EMBEDDING_TIMEOUT_MS || '30000');
    return Number.isFinite(val) && val >= 2000 ? Math.trunc(val) : 30000;
  },
  get embeddingMaxRetries() {
    const val = Number(process.env.EMBEDDING_MAX_RETRIES || '2');
    return Number.isFinite(val) ? Math.min(Math.max(Math.trunc(val), 0), 5) : 2;
  },
  get embeddingMaxChars() {
    const val = Number(process.env.EMBEDDING_MAX_CHARS || '3200');
    return Number.isFinite(val) && val >= 512 ? Math.min(Math.trunc(val), 12000) : 3200;
  },
  get codebaseStallThresholdMs() {
    const val = Number(process.env.CODEBASE_STALL_THRESHOLD_MS || '120000');
    return Number.isFinite(val) && val >= 15000 ? Math.trunc(val) : 120000;
  },
  get atlasVectorSearchEnabled() {
    return String(process.env.ATLAS_VECTOR_SEARCH_ENABLED || 'false').trim().toLowerCase() === 'true';
  },
  get atlasVectorIndexName() {
    return (process.env.ATLAS_VECTOR_INDEX_NAME || 'codebase_vector_index').trim();
  },
  get codebaseMaxZipBytes() {
    const val = Number(process.env.CODEBASE_MAX_ZIP_BYTES || String(25 * 1024 * 1024));
    return Number.isFinite(val) && val > 0 ? val : 25 * 1024 * 1024;
  },
  get codebaseMaxExtractedBytes() {
    const val = Number(process.env.CODEBASE_MAX_EXTRACTED_BYTES || String(50 * 1024 * 1024));
    return Number.isFinite(val) && val > 0 ? val : 50 * 1024 * 1024;
  },
  get codebaseMaxFileBytes() {
    const val = Number(process.env.CODEBASE_MAX_FILE_BYTES || String(512 * 1024));
    return Number.isFinite(val) && val > 0 ? val : 512 * 1024;
  },
  get codebaseMaxFiles() {
    const val = Number(process.env.CODEBASE_MAX_FILES || '1500');
    return Number.isFinite(val) && val > 0 ? Math.trunc(val) : 1500;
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
