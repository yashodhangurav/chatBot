import { getConfiguredOllamaBaseUrl, getConfiguredOllamaModel } from './models.service.js';

function formatMessagesForOllama(messages, systemInstruction) {
  const formatted = [];
  if (systemInstruction && systemInstruction.trim() !== '') {
    formatted.push({ role: 'system', content: systemInstruction.trim() });
  }

  for (const msg of messages) {
    if (!msg || typeof msg.content !== 'string' || msg.content.trim() === '') continue;
    const role = msg.role === 'assistant' || msg.role === 'model' ? 'assistant' : 'user';
    formatted.push({ role, content: msg.content.trim() });
  }
  return formatted;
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
        message: `Ollama returned status ${res.status}. Run 'ollama serve' locally.`,
      };
    }

    const data = await res.json();
    const installedModels = Array.isArray(data?.models) ? data.models : [];
    const hasExactModel = installedModels.some(
      (m) => m.name === targetModel || m.model === targetModel
    );

    if (!hasExactModel) {
      return {
        status: 'not_configured',
        message: `Ollama is running, but model '${targetModel}' was not found in 'ollama list'.`,
      };
    }

    return {
      status: 'available',
      message: `Connected to local Ollama (${targetModel})`,
    };
  } catch {
    return {
      status: 'offline',
      message: `Ollama is offline at ${baseUrl}. Start it with 'ollama serve'.`,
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

  const connectController = new AbortController();
  const connectTimeout = setTimeout(() => {
    connectController.abort(new Error('OLLAMA_TIMEOUT'));
  }, 20000);

  const onUserAbort = () => connectController.abort(new Error('USER_ABORT'));
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(connectTimeout);
      return;
    }
    options.signal.addEventListener('abort', onUserAbort);
  }

  let response;
  try {
    response = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: formattedMessages, stream: true }),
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
        `Connection to Ollama at ${baseUrl} timed out. Ensure Ollama is running ('ollama serve') and '${model}' is loaded.`
      );
    }
    throw new Error(
      `Ollama is not running or unreachable at ${baseUrl}. Start the local server by running 'ollama serve' in your terminal.`
    );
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
