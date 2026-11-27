import { envConfig } from '../../config/env.js';
import { getConfiguredOllamaBaseUrl } from '../ai/models.service.js';

function getEmbeddingBaseUrl() {
  return (process.env.OLLAMA_EMBED_BASE_URL || getConfiguredOllamaBaseUrl() || 'http://127.0.0.1:11434')
    .trim()
    .replace(/\/+$/, '');
}

function modelMatches(installedTag, configuredModel) {
  const a = String(installedTag || '').trim().toLowerCase();
  const b = String(configuredModel || '').trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (!b.includes(':') && a === `${b}:latest`) return true;
  if (!a.includes(':') && b === `${a}:latest`) return true;
  return a.split(':')[0] === b.split(':')[0] && (!b.includes(':') || a === b);
}

export function isValidVector(vec) {
  return (
    Array.isArray(vec) &&
    vec.length > 0 &&
    vec.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function validateEmbeddingVectors(vectors, expectedCount) {
  if (!Array.isArray(vectors) || vectors.length !== expectedCount) {
    return `Expected ${expectedCount} embedding vectors, received ${Array.isArray(vectors) ? vectors.length : typeof vectors}.`;
  }
  let expectedDims = null;
  for (let i = 0; i < vectors.length; i += 1) {
    const v = vectors[i];
    if (!isValidVector(v)) {
      return `Invalid or empty embedding vector at batch index ${i}.`;
    }
    if (expectedDims === null) {
      expectedDims = v.length;
    } else if (v.length !== expectedDims) {
      return `Inconsistent embedding vector dimensions (${v.length} vs ${expectedDims}) at batch index ${i}.`;
    }
  }
  return null;
}

function createPermanentError(message, statusCode = 400) {
  const err = new Error(message);
  err.permanent = true;
  err.statusCode = statusCode;
  return err;
}

function isTransientEmbeddingError(err) {
  if (!err) return false;
  if (err.name === 'AbortError' && err.permanent) return false;
  if (err.permanent) return false;
  if (typeof err.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 429) {
    return false;
  }
  return true;
}

function buildTimedSignal(externalSignal, timeoutMs) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([externalSignal, timeoutSignal]);
  }
  return timeoutSignal;
}

/**
 * Checks whether the configured embedding provider/model is reachable and verified.
 */
export async function checkEmbeddingAvailability() {
  const provider = envConfig.embeddingProvider;
  const model = envConfig.embeddingModel;

  if (provider !== 'ollama') {
    return {
      available: false,
      provider,
      model,
      dimensions: null,
      reason: `Unsupported EMBEDDING_PROVIDER "${provider}". Configure EMBEDDING_PROVIDER=ollama with nomic-embed-text.`,
    };
  }

  const baseUrl = getEmbeddingBaseUrl();

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        available: false,
        provider,
        model,
        dimensions: null,
        reason: `Ollama returned HTTP ${res.status} while checking installed embedding models.`,
      };
    }

    const payload = await res.json();
    const models = Array.isArray(payload?.models) ? payload.models : [];
    const matched = models.find((m) => modelMatches(m?.name || m?.model, model));

    if (!matched) {
      return {
        available: false,
        provider,
        model,
        dimensions: null,
        reason: `Ollama is running, but embedding model "${model}" is not installed. Run: ollama pull ${model}`,
      };
    }

    return {
      available: true,
      provider,
      model: matched.name || matched.model || model,
      dimensions: model.includes('nomic-embed-text') ? 768 : null,
      reason: `Ready (${matched.name || model} via local Ollama)`,
    };
  } catch (err) {
    return {
      available: false,
      provider,
      model,
      dimensions: null,
      reason: `Ollama embedding service unreachable at ${baseUrl}: ${err instanceof Error ? err.message : 'connection failed'}`,
    };
  }
}

async function embedViaModernEndpoint(baseUrl, model, inputs, signal) {
  const res = await fetch(`${baseUrl}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: inputs }),
    signal: buildTimedSignal(signal, envConfig.embeddingTimeoutMs),
  });

  if (res.status === 404) {
    const fallbackErr = new Error('LEGACY_EMBED_FALLBACK');
    fallbackErr.code = 'LEGACY_EMBED_FALLBACK';
    throw fallbackErr;
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const msg = `Ollama /api/embed failed (${res.status}): ${text.slice(0, 220)}`;
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      const err = new Error(msg);
      err.statusCode = res.status;
      err.isContextOverflow = /context|length|too long|token/i.test(text);
      err.permanent = true;
      throw err;
    }
    const transient = new Error(msg);
    transient.statusCode = res.status;
    throw transient;
  }

  const data = await res.json();
  const vectors = Array.isArray(data?.embeddings) ? data.embeddings : null;
  const validationErr = validateEmbeddingVectors(vectors, inputs.length);
  if (validationErr) {
    throw createPermanentError(`Ollama /api/embed validation error: ${validationErr}`, 502);
  }

  return vectors;
}

async function embedViaLegacyEndpoint(baseUrl, model, inputs, signal) {
  const vectors = [];
  for (const prompt of inputs) {
    const res = await fetch(`${baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt }),
      signal: buildTimedSignal(signal, envConfig.embeddingTimeoutMs),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const msg = `Ollama /api/embeddings failed (${res.status}): ${text.slice(0, 220)}`;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        const err = new Error(msg);
        err.statusCode = res.status;
        err.isContextOverflow = /context|length|too long|token/i.test(text);
        err.permanent = true;
        throw err;
      }
      const transient = new Error(msg);
      transient.statusCode = res.status;
      throw transient;
    }

    const data = await res.json();
    if (!isValidVector(data?.embedding)) {
      throw createPermanentError('Ollama /api/embeddings returned a malformed embedding vector.', 502);
    }
    vectors.push(data.embedding);
  }
  return vectors;
}

async function requestBatchEmbeddingsRaw(baseUrl, model, batchInputs, signal) {
  try {
    return await embedViaModernEndpoint(baseUrl, model, batchInputs, signal);
  } catch (err) {
    if (err?.code === 'LEGACY_EMBED_FALLBACK') {
      return await embedViaLegacyEndpoint(baseUrl, model, batchInputs, signal);
    }
    throw err;
  }
}

/**
 * Requests embeddings for one bounded batch with transient retry + adaptive split if oversized.
 */
async function embedSingleBatchSafe(baseUrl, model, batchInputs, { signal, maxRetries = 2 } = {}) {
  let attempt = 0;
  while (true) {
    if (signal?.aborted) {
      throw createPermanentError('Embedding cancelled.', 499);
    }
    try {
      return await requestBatchEmbeddingsRaw(baseUrl, model, batchInputs, signal);
    } catch (err) {
      // If a batch fails due to input length overflow, split and/or tighten length clamp once cleanly
      if (err?.isContextOverflow) {
        if (batchInputs.length > 1) {
          const mid = Math.ceil(batchInputs.length / 2);
          const left = await embedSingleBatchSafe(baseUrl, model, batchInputs.slice(0, mid), { signal, maxRetries });
          const right = await embedSingleBatchSafe(baseUrl, model, batchInputs.slice(mid), { signal, maxRetries });
          return [...left, ...right];
        }
        if (batchInputs[0].length > 1400) {
          const tightened = [batchInputs[0].slice(0, 1400)];
          return await requestBatchEmbeddingsRaw(baseUrl, model, tightened, signal);
        }
      }

      if (!isTransientEmbeddingError(err) || attempt >= maxRetries) {
        throw err;
      }

      attempt += 1;
      const delayMs = 450 * attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function normalizeEmbedInput(text) {
  const maxChars = envConfig.embeddingMaxChars;
  const cleaned = String(text || '').trim();
  if (!cleaned) return ' ';
  return cleaned.slice(0, maxChars);
}

/**
 * Processes an arbitrary array of items in controlled batches, calling onBatchSuccess
 * immediately after each batch so callers persist partial progress in MongoDB.
 */
export async function processChunkEmbeddingBatches({
  items,
  getText,
  onBatchSuccess,
  onBatchError,
  signal,
  batchSize = envConfig.embeddingBatchSize,
  concurrency = envConfig.embeddingConcurrency,
  maxRetries = envConfig.embeddingMaxRetries,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      available: true,
      provider: envConfig.embeddingProvider,
      model: envConfig.embeddingModel,
      totalItems: 0,
      succeededCount: 0,
      failedCount: 0,
      failedBatches: 0,
      dimensions: null,
      error: null,
      cancelled: false,
    };
  }

  const check = await checkEmbeddingAvailability();
  if (!check.available) {
    return {
      available: false,
      provider: check.provider,
      model: check.model,
      totalItems: items.length,
      succeededCount: 0,
      failedCount: items.length,
      failedBatches: Math.ceil(items.length / batchSize),
      dimensions: null,
      error: check.reason,
      cancelled: false,
    };
  }

  const baseUrl = getEmbeddingBaseUrl();
  const model = check.model;
  const safeBatchSize = Math.max(1, Math.min(batchSize, 64));
  const batches = [];
  for (let i = 0; i < items.length; i += safeBatchSize) {
    batches.push({
      batchIndex: batches.length,
      batchItems: items.slice(i, i + safeBatchSize),
    });
  }

  let cursor = 0;
  let succeededCount = 0;
  let failedCount = 0;
  let failedBatches = 0;
  let consecutiveFatalFailures = 0;
  let detectedDimensions = null;
  let lastError = null;
  let cancelled = false;
  let fatalHalted = false;

  const workerCount = Math.max(1, Math.min(concurrency, 3));

  async function worker() {
    while (!fatalHalted && !cancelled) {
      if (signal?.aborted) {
        cancelled = true;
        return;
      }
      const nextIdx = cursor;
      cursor += 1;
      if (nextIdx >= batches.length) return;

      const { batchIndex, batchItems } = batches[nextIdx];
      const texts = batchItems.map((item) => normalizeEmbedInput(getText(item)));

      try {
        const vectors = await embedSingleBatchSafe(baseUrl, model, texts, {
          signal,
          maxRetries,
        });
        consecutiveFatalFailures = 0;
        if (detectedDimensions === null && vectors[0]) {
          detectedDimensions = vectors[0].length;
        }
        succeededCount += vectors.length;

        if (onBatchSuccess) {
          await onBatchSuccess({
            batchIndex,
            totalBatches: batches.length,
            batchItems,
            vectors,
            model,
            succeededCount,
            failedBatches,
          });
        }
      } catch (err) {
        if (signal?.aborted || err?.statusCode === 499) {
          cancelled = true;
          return;
        }
        const msg = err instanceof Error ? err.message : 'Batch embedding failed.';
        lastError = msg;
        failedBatches += 1;
        failedCount += batchItems.length;
        consecutiveFatalFailures += 1;
        console.error(
          `[codebase:embedding] Batch ${batchIndex + 1}/${batches.length} failed:`,
          msg
        );

        if (onBatchError) {
          await onBatchError({
            batchIndex,
            totalBatches: batches.length,
            batchItems,
            error: msg,
            failedBatches,
          });
        }

        // Stop hammering if Ollama daemon appears unreachable cleanly across consecutive batches
        if (consecutiveFatalFailures >= 2 && /ECONNREFUSED|fetch failed|unreachable/i.test(msg)) {
          fatalHalted = true;
          return;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return {
    available: true,
    provider: check.provider,
    model,
    totalItems: items.length,
    succeededCount,
    failedCount,
    failedBatches,
    dimensions: detectedDimensions,
    error: lastError,
    cancelled,
  };
}

/**
 * Convenience helper returning all vectors in order (used for small tests / query embedding).
 */
export async function generateEmbeddingsBatch(texts, { signal } = {}) {
  const cleanList = Array.isArray(texts) ? texts : [];
  if (cleanList.length === 0) {
    return {
      available: true,
      provider: envConfig.embeddingProvider,
      model: envConfig.embeddingModel,
      embeddings: [],
      error: null,
    };
  }

  const ordered = new Array(cleanList.length);
  const indexed = cleanList.map((text, idx) => ({ idx, text }));

  const summary = await processChunkEmbeddingBatches({
    items: indexed,
    getText: (it) => it.text,
    signal,
    onBatchSuccess: ({ batchItems, vectors }) => {
      for (let i = 0; i < batchItems.length; i += 1) {
        ordered[batchItems[i].idx] = vectors[i];
      }
    },
  });

  if (!summary.available || summary.failedBatches > 0 || ordered.some((v) => !isValidVector(v))) {
    return {
      available: summary.available,
      provider: summary.provider,
      model: summary.model,
      embeddings: [],
      error: summary.error || 'One or more embedding batches failed validation.',
    };
  }

  return {
    available: true,
    provider: summary.provider,
    model: summary.model,
    embeddings: ordered,
    error: null,
  };
}

export async function generateQueryEmbedding(queryText, options = {}) {
  const clean = String(queryText || '').trim();
  if (!clean) {
    return {
      available: false,
      provider: envConfig.embeddingProvider,
      model: envConfig.embeddingModel,
      embedding: null,
      error: 'Empty query text',
    };
  }

  const batchResult = await generateEmbeddingsBatch([clean], options);
  if (!batchResult.available || batchResult.embeddings.length === 0) {
    return {
      available: false,
      provider: batchResult.provider,
      model: batchResult.model,
      embedding: null,
      error: batchResult.error,
    };
  }

  return {
    available: true,
    provider: batchResult.provider,
    model: batchResult.model,
    embedding: batchResult.embeddings[0],
    error: null,
  };
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
