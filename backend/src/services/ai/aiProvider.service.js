import {
  buildOllamaModelDescriptor,
  getConfiguredModels,
  getModelCapabilities,
  validateProviderAndModel,
} from './models.service.js';
import { streamGeminiResponse } from './gemini.service.js';
import { streamGroqResponse } from './groq.service.js';
import { checkOllamaAvailability, fetchAndCacheOllamaCapabilities, streamOllamaResponse } from './ollama.service.js';

export async function getEffectiveModelCapabilities(provider, model) {
  if (provider === 'ollama') {
    await fetchAndCacheOllamaCapabilities([model]);
  }
  return getModelCapabilities(provider, model);
}

export async function executeProviderStream(request) {
  const { provider, model } = validateProviderAndModel(request.provider, request.model);

  const capabilities = await getEffectiveModelCapabilities(provider, model);
  const hasAnyImages = (request.messages || []).some(
    (m) => Array.isArray(m?.resolvedImages) && m.resolvedImages.length > 0
  );

  if (hasAnyImages && !capabilities.supportsImages) {
    const err = new Error(
      'This model does not support image analysis. Please select a vision-capable model.'
    );
    err.statusCode = 400;
    throw err;
  }

  const options = {
    model,
    systemInstruction: request.systemInstruction,
    signal: request.signal,
  };

  if (provider === 'gemini') {
    return { provider, model, stream: streamGeminiResponse(request.messages, options) };
  }

  if (provider === 'groq') {
    return { provider, model, stream: streamGroqResponse(request.messages, options) };
  }

  return { provider: 'ollama', model, stream: streamOllamaResponse(request.messages, options) };
}

export async function getAvailableModelsStatus() {
  const ollamaCheck = await checkOllamaAvailability();
  const configured = getConfiguredModels();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '');
  const hasGroqKey = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim() !== '');

  const installedByName = new Map();
  const seenDigests = new Set();

  for (const m of ollamaCheck.installedModels || []) {
    const tag = String(m?.name || m?.model || '').trim();
    if (tag) {
      installedByName.set(tag, m);
    }
  }

  const results = configured.map((item) => {
    const capabilities = getModelCapabilities(item.provider, item.model);

    if (item.provider === 'gemini') {
      return {
        ...item,
        capabilities,
        status: hasGeminiKey ? 'available' : 'not_configured',
        statusMessage: hasGeminiKey ? 'API configured' : 'Missing GEMINI_API_KEY',
      };
    }

    if (item.provider === 'groq') {
      return {
        ...item,
        capabilities,
        status: hasGroqKey ? 'available' : 'not_configured',
        statusMessage: hasGroqKey ? 'API configured' : 'Missing GROQ_API_KEY',
      };
    }

    const installedMeta = installedByName.get(item.model);
    if (installedMeta?.digest) {
      seenDigests.add(installedMeta.digest);
    }

    if (ollamaCheck.status === 'offline') {
      return {
        ...item,
        capabilities,
        status: 'offline',
        statusMessage: ollamaCheck.message,
      };
    }

    if (!installedMeta) {
      return {
        ...item,
        capabilities,
        status: 'not_configured',
        statusMessage: `Ollama is running, but model '${item.model}' was not found in 'ollama list'.`,
      };
    }

    return {
      ...item,
      capabilities,
      status: 'available',
      statusMessage: `Connected to local Ollama (${item.model})`,
    };
  });

  // Automatically expose any additional pulled local Ollama chat models (ignoring digests & embedding-only models)
  const EMBEDDING_ONLY_MODEL_RE =
    /^(?:nomic-embed|mxbai-embed|all-minilm|snowflake-arctic-embed|bge-|jina-embeddings|paraphrase-multilingual)/i;

  for (const [tag, meta] of installedByName.entries()) {
    if (EMBEDDING_ONLY_MODEL_RE.test(tag)) continue;
    const alreadyListed = results.some((r) => r.provider === 'ollama' && r.model === tag);
    if (alreadyListed) continue;
    if (meta?.digest && seenDigests.has(meta.digest)) continue;
    if (meta?.digest) seenDigests.add(meta.digest);

    results.push({
      ...buildOllamaModelDescriptor(tag),
      status: 'available',
      statusMessage: `Connected to local Ollama (${tag})`,
    });
  }

  return results;
}
