import {
  getConfiguredOllamaBaseUrl,
  getConfiguredOllamaModel,
  hasCachedOllamaCapabilities,
  registerDiscoveredOllamaModels,
  registerOllamaModelCapabilities,
} from './models.service.js';

function formatMessagesForOllama(messages, systemInstruction) {
  const formatted = [];
  if (systemInstruction && systemInstruction.trim() !== '') {
    formatted.push({ role: 'system', content: systemInstruction.trim() });
  }

  for (const msg of messages) {
    if (!msg) continue;
    const role = msg.role === 'assistant' || msg.role === 'model' ? 'assistant' : 'user';
    const images = Array.isArray(msg.resolvedImages)
      ? msg.resolvedImages
          .map((img) => (typeof img?.base64 === 'string' ? img.base64.trim() : ''))
          .filter(Boolean)
      : [];

    const rawText = typeof msg.content === 'string' ? msg.content.trim() : '';
    if (!rawText && images.length === 0) continue;

    const entry = {
      role,
      content: rawText || 'Please analyze the attached image(s).',
    };
    if (images.length > 0 && role === 'user') {
      entry.images = images;
    }

    formatted.push(entry);
  }
  return formatted;
}

export async function fetchAndCacheOllamaCapabilities(modelNames = []) {
  const baseUrl = getConfiguredOllamaBaseUrl();
  const uncached = modelNames
    .map((m) => String(m || '').trim())
    .filter((m) => m && !hasCachedOllamaCapabilities(m))
    .slice(0, 12);

  if (uncached.length === 0) return;

  await Promise.allSettled(
    uncached.map(async (modelName) => {
      try {
        const res = await fetch(`${baseUrl}/api/show`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: modelName }),
          signal: AbortSignal.timeout(1500),
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        registerOllamaModelCapabilities(modelName, data);
      } catch {
        // Non-fatal fallback to static registry
      }
    })
  );
}

export async function checkOllamaAvailability() {
  const baseUrl = getConfiguredOllamaBaseUrl();
  const targetModel = getConfiguredOllamaModel();

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        status: 'offline',
        installedModels: [],
        message: 'Cannot connect to your local Ollama service.',
      };
    }

    const data = await res.json();
    const installedModels = Array.isArray(data?.models) ? data.models : [];
    const installedNames = installedModels
      .map((m) => String(m?.name || m?.model || '').trim())
      .filter(Boolean);

    registerDiscoveredOllamaModels(installedNames);
    await fetchAndCacheOllamaCapabilities(installedNames);

    const hasExactModel = installedNames.includes(targetModel);

    if (!hasExactModel) {
      return {
        status: 'not_configured',
        installedModels,
        message: `Ollama is running, but model '${targetModel}' was not found in 'ollama list'.`,
      };
    }

    return {
      status: 'available',
      installedModels,
      message: `Connected to local Ollama (${targetModel})`,
    };
  } catch {
    return {
      status: 'offline',
      installedModels: [],
      message: 'Cannot connect to your local Ollama service.',
    };
  }
}

export async function* streamOllamaResponse(messages, options = {}) {
  const baseUrl = getConfiguredOllamaBaseUrl();
  const model = options.model || getConfiguredOllamaModel();
  const formattedMessages = formatMessagesForOllama(messages, options.systemInstruction);

  if (formattedMessages.length === 0) {
    throw new Error('No valid user messages provided for Ollama.');
  }

  const totalImages = formattedMessages.reduce(
    (sum, m) => sum + (Array.isArray(m.images) ? m.images.length : 0),
    0
  );
  if (totalImages > 0) {
    console.info(`[Ollama] Dispatching multimodal request -> model=${model} messages=${formattedMessages.length} images=${totalImages}`);
  }

  const connectController = new AbortController();
  const connectTimeout = setTimeout(() => {
    connectController.abort(new Error('OLLAMA_TIMEOUT'));
  }, 120000);

  const onUserAbort = () => connectController.abort(new Error('USER_ABORT'));
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(connectTimeout);
      return;
    }
    options.signal.addEventListener('abort', onUserAbort);
  }

  const requestBody = {
    model,
    messages: formattedMessages,
    stream: true,
    ...(process.env.OLLAMA_THINK === 'true' ? {} : { think: false }),
  };

  let response;
  try {
    response = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: connectController.signal,
    });
    clearTimeout(connectTimeout);
  } catch (err) {
    clearTimeout(connectTimeout);
    if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
    if (options.signal?.aborted) return;

    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('OLLAMA_TIMEOUT') || (err instanceof Error && err.name === 'TimeoutError')) {
      throw new Error(
        `Connection to your local Ollama service timed out while processing '${model}'.`
      );
    }
    throw new Error('Cannot connect to your local Ollama service.');
  }

  if (!response.ok) {
    if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
    let detail = '';
    try {
      const errBody = await response.json();
      detail = errBody?.error || '';
    } catch {
      // Ignore
    }

    if (response.status === 404 || detail.toLowerCase().includes('not found')) {
      throw new Error(
        `Model '${model}' was not found in Ollama. Run 'ollama list' to verify installed models.`
      );
    }
    throw new Error(detail || `Ollama returned HTTP error ${response.status}.`);
  }

  if (!response.body) {
    if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
    throw new Error('Ollama response stream body is empty.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (options.signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.error) throw new Error(String(parsed.error));
          const content = parsed?.message?.content;
          if (typeof content === 'string' && content.length > 0) yield content;
          if (parsed?.done === true) return;
        } catch (parseErr) {
          if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
            throw parseErr;
          }
        }
      }
    }
  } finally {
    if (options.signal) options.signal.removeEventListener('abort', onUserAbort);
    reader.releaseLock();
  }
}
