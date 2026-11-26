const discoveredOllamaModels = new Set();
const discoveredOllamaCapabilities = new Map();

const OLLAMA_DISPLAY_NAMES = {
  'qwen3.5:4b': 'Qwen 3.5 4B',
  'gamma3:1b': 'Gamma 3.1B',
  'gemma3:1b': 'Gemma 3 1B',
};

const KNOWN_OLLAMA_VISION_PATTERNS = [
  /^qwen3\.5(?::|$)/i,
  /^qwen(?:2\.5|2|3)-?vl/i,
  /^llava/i,
  /^bakllava/i,
  /^minicpm-v/i,
  /^moondream/i,
  /^llama3\.2-vision/i,
  /^granite3\.2-vision/i,
  /^mistral-small3\.1/i,
  /^gemma3:(?:4b|12b|27b)/i,
  /^gamma3:(?:4b|12b|27b)/i,
];

const KNOWN_OLLAMA_TOOLS_PATTERNS = [
  /^qwen3\.5(?::|$)/i,
  /^qwen3(?::|$)/i,
  /^qwen2\.5(?::|$)/i,
  /^llama3\.[123]/i,
  /^mistral/i,
];

const KNOWN_GROQ_VISION_PATTERNS = [
  /llama-4-scout/i,
  /llama-4-maverick/i,
  /vision/i,
];

export function inferStaticOllamaCapabilities(modelTag) {
  const clean = String(modelTag || '').trim();
  const supportsVision = KNOWN_OLLAMA_VISION_PATTERNS.some((re) => re.test(clean));
  const supportsTools = KNOWN_OLLAMA_TOOLS_PATTERNS.some((re) => re.test(clean));
  const contextLength = /^qwen3\.5/i.test(clean)
    ? 262144
    : /^g[ae]mma3:1b/i.test(clean)
      ? 32768
      : null;

  return {
    supportsVision,
    supportsImages: supportsVision,
    supportsTools,
    supportsStreaming: true,
    contextLength,
  };
}

export function registerOllamaModelCapabilities(modelName, showPayload) {
  const cleanName = String(modelName || '').trim();
  if (!cleanName || !showPayload || typeof showPayload !== 'object') return;

  const caps = Array.isArray(showPayload.capabilities)
    ? showPayload.capabilities.map((c) => String(c).trim().toLowerCase())
    : [];

  let contextLength = null;
  if (showPayload.model_info && typeof showPayload.model_info === 'object') {
    for (const [k, v] of Object.entries(showPayload.model_info)) {
      if (k.endsWith('.context_length') && typeof v === 'number' && Number.isFinite(v)) {
        contextLength = v;
        break;
      }
    }
  }

  const staticFallback = inferStaticOllamaCapabilities(cleanName);
  const supportsVision =
    caps.length > 0 ? caps.includes('vision') : staticFallback.supportsVision;
  const supportsTools =
    caps.length > 0 ? caps.includes('tools') : staticFallback.supportsTools;

  discoveredOllamaCapabilities.set(cleanName, {
    supportsVision,
    supportsImages: supportsVision,
    supportsTools,
    supportsStreaming: true,
    contextLength: contextLength ?? staticFallback.contextLength,
  });
}

export function hasCachedOllamaCapabilities(modelName) {
  return discoveredOllamaCapabilities.has(String(modelName || '').trim());
}

export function getModelCapabilities(provider, modelTag) {
  const cleanProvider = String(provider || 'gemini').trim().toLowerCase();
  const cleanModel = String(modelTag || '').trim();

  if (cleanProvider === 'gemini') {
    return {
      modelName: cleanModel || getConfiguredGeminiModel(),
      provider: 'gemini',
      localOrCloud: 'cloud',
      supportsStreaming: true,
      supportsImages: true,
      supportsVision: true,
      supportsTools: true,
      contextLength: 1048576,
    };
  }

  if (cleanProvider === 'groq') {
    const modelName = cleanModel || getConfiguredGroqModel();
    const supportsVision = KNOWN_GROQ_VISION_PATTERNS.some((re) => re.test(modelName));
    return {
      modelName,
      provider: 'groq',
      localOrCloud: 'cloud',
      supportsStreaming: true,
      supportsImages: supportsVision,
      supportsVision,
      supportsTools: true,
      contextLength: 131072,
    };
  }

  const modelName = cleanModel || getConfiguredOllamaModel();
  const discovered = discoveredOllamaCapabilities.get(modelName);
  const base = discovered || inferStaticOllamaCapabilities(modelName);

  return {
    modelName,
    provider: 'ollama',
    localOrCloud: 'local',
    supportsStreaming: true,
    supportsImages: Boolean(base.supportsVision),
    supportsVision: Boolean(base.supportsVision),
    supportsTools: Boolean(base.supportsTools),
    contextLength: base.contextLength ?? null,
  };
}

export function getConfiguredGeminiModel() {
  return (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
}

export function getConfiguredGroqModel() {
  return (process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();
}

export function getConfiguredOllamaBaseUrl() {
  return (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').trim().replace(/\/+$/, '');
}

export function getConfiguredOllamaModel() {
  return (process.env.OLLAMA_MODEL || 'qwen3.5:4b').trim();
}

export function getConfiguredOllamaModels() {
  const primary = getConfiguredOllamaModel();
  const rawList = process.env.OLLAMA_MODELS || '';
  const extra = rawList
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return Array.from(new Set([primary, ...extra]));
}

export function registerDiscoveredOllamaModels(modelNames) {
  if (!Array.isArray(modelNames)) return;
  for (const name of modelNames) {
    if (typeof name === 'string' && name.trim() !== '') {
      discoveredOllamaModels.add(name.trim());
    }
  }
}

export function formatOllamaDisplayName(modelTag) {
  const clean = String(modelTag || '').trim();
  if (!clean) return 'Ollama Local';
  if (OLLAMA_DISPLAY_NAMES[clean]) return OLLAMA_DISPLAY_NAMES[clean];

  const [base, sizeTag] = clean.split(':');
  const titleBase = base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return sizeTag ? `${titleBase} ${sizeTag.toUpperCase()}` : titleBase;
}

export function buildOllamaModelDescriptor(modelTag) {
  return {
    id: `ollama:${modelTag}`,
    provider: 'ollama',
    name: formatOllamaDisplayName(modelTag),
    subtitle: 'Local AI · Ollama',
    model: modelTag,
    type: 'Local AI',
    tag: 'Ollama',
    capabilities: getModelCapabilities('ollama', modelTag),
  };
}

export function getConfiguredModels() {
  const ollamaModels = getConfiguredOllamaModels().map((modelTag) =>
    buildOllamaModelDescriptor(modelTag)
  );

  const geminiModel = getConfiguredGeminiModel();
  const groqModel = getConfiguredGroqModel();

  return [
    {
      id: 'gemini',
      provider: 'gemini',
      name: 'Google Gemini',
      subtitle: 'Cloud AI · Google',
      model: geminiModel,
      type: 'Cloud AI',
      tag: 'Google',
      capabilities: getModelCapabilities('gemini', geminiModel),
    },
    {
      id: 'groq',
      provider: 'groq',
      name: 'Groq',
      subtitle: 'Fast AI · Groq',
      model: groqModel,
      type: 'Fast Cloud AI',
      tag: 'Groq',
      capabilities: getModelCapabilities('groq', groqModel),
    },
    ...ollamaModels,
  ];
}

export function validateProviderAndModel(requestedProvider, requestedModel) {
  const providerStr =
    requestedProvider === undefined || requestedProvider === null || requestedProvider === ''
      ? 'gemini'
      : String(requestedProvider).trim().toLowerCase();

  if (providerStr !== 'gemini' && providerStr !== 'groq' && providerStr !== 'ollama') {
    throw new Error(
      `Unsupported AI provider "${String(requestedProvider)}". Allowed providers: gemini, groq, ollama.`
    );
  }

  if (providerStr === 'ollama') {
    const allowedOllama = new Set([
      ...getConfiguredOllamaModels(),
      ...discoveredOllamaModels,
    ]);
    const defaultOllama = getConfiguredOllamaModel();

    if (
      requestedModel !== undefined &&
      requestedModel !== null &&
      String(requestedModel).trim() !== ''
    ) {
      const reqModelStr = String(requestedModel).trim();
      if (!allowedOllama.has(reqModelStr)) {
        throw new Error(
          `Model "${reqModelStr}" is not permitted for provider "ollama". Allowed models: ${Array.from(allowedOllama).join(', ')}.`
        );
      }
      return { provider: 'ollama', model: reqModelStr };
    }

    return { provider: 'ollama', model: defaultOllama };
  }

  const allowedModel =
    providerStr === 'gemini' ? getConfiguredGeminiModel() : getConfiguredGroqModel();

  if (requestedModel !== undefined && requestedModel !== null && String(requestedModel).trim() !== '') {
    const reqModelStr = String(requestedModel).trim();
    if (reqModelStr !== allowedModel) {
      throw new Error(
        `Model "${reqModelStr}" is not permitted for provider "${providerStr}". Configured model is "${allowedModel}".`
      );
    }
  }

  return {
    provider: providerStr,
    model: allowedModel,
  };
}
