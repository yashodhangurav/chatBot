import { getConfiguredGroqModel } from './models.service.js';

function formatMessagesForGroq(messages, systemInstruction) {
  const formatted = [];
  if (systemInstruction && systemInstruction.trim() !== '') {
    formatted.push({ role: 'system', content: systemInstruction.trim() });
  }

  for (const msg of messages) {
    if (!msg) continue;
    const role = msg.role === 'assistant' || msg.role === 'model' ? 'assistant' : 'user';
    const text = typeof msg.content === 'string' ? msg.content.trim() : '';
    const images = Array.isArray(msg.resolvedImages) ? msg.resolvedImages : [];

    if (!text && images.length === 0) continue;

    if (role === 'user' && images.length > 0) {
      const parts = [
        { type: 'text', text: text || 'Please analyze the attached image(s).' },
        ...images
          .filter((img) => img?.base64 && img?.mimeType)
          .map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
          })),
      ];
      formatted.push({ role, content: parts });
    } else {
      formatted.push({ role, content: text });
    }
  }
  return formatted;
}

function sanitizeGroqError(message) {
  const key = process.env.GROQ_API_KEY;
  if (key && key.length > 5) {
    return String(message).replaceAll(key, '[REDACTED_API_KEY]');
  }
  return message;
}

function createTimedAbortSignal(timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('REQUEST_TIMEOUT'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort);
    }
  }

  return {
    signal: controller.signal,
    wasTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

export async function* streamGroqResponse(messages, options = {}) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }

  const model = options.model || getConfiguredGroqModel();
  const formattedMessages = formatMessagesForGroq(messages, options.systemInstruction);
  if (formattedMessages.length === 0) {
    throw new Error('No valid messages provided for Groq.');
  }

  const payload = JSON.stringify({
    model,
    messages: formattedMessages,
    stream: true,
  });

  let response = null;
  let lastFetchErr = null;
  let timedOutErr = false;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (options.signal?.aborted) return;

    const timed = createTimedAbortSignal(15000, options.signal);
    try {
      response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: payload,
        signal: timed.signal,
      });
      timed.cleanup();
      lastFetchErr = null;
      break;
    } catch (err) {
      timedOutErr = timed.wasTimeout();
      timed.cleanup();
      if (options.signal?.aborted) return;
      lastFetchErr = err;
      if (attempt === 0 && !timedOutErr) {
        await new Promise((resolve) => setTimeout(resolve, 450));
      } else {
        break;
      }
    }
  }

  if (!response) {
    if (timedOutErr) {
      throw new Error(
        'Connection to Groq API timed out. Please check your internet connection or try another model.'
      );
    }
    const errMsg = lastFetchErr instanceof Error ? lastFetchErr.message : '';
    const detail =
      errMsg && !errMsg.toLowerCase().includes('fetch failed') && !errMsg.toLowerCase().includes('abort')
        ? ` (${sanitizeGroqError(errMsg)})`
        : '';
    throw new Error(
      `Unable to connect to Groq API${detail}. Please check your internet connection or try another model.`
    );
  }

  if (!response.ok) {
    let errorDetail = `Groq API error (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) errorDetail = errJson.error.message;
    } catch {
      // Fallback
    }

    if (response.status === 401) {
      throw new Error('Invalid Groq API key. Please verify GROQ_API_KEY on the server.');
    }
    if (response.status === 429) {
      throw new Error('Groq API rate limit exceeded. Please wait a moment and try again.');
    }
    if (response.status === 404) {
      throw new Error(`Groq model "${model}" is unavailable or does not exist.`);
    }
    throw new Error(sanitizeGroqError(errorDetail));
  }

  if (!response.body) {
    throw new Error('Groq response stream body is unavailable.');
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
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const dataPayload = trimmed.slice(5).trim();
        if (dataPayload === '[DONE]') return;

        try {
          const parsed = JSON.parse(dataPayload);
          const deltaContent = parsed?.choices?.[0]?.delta?.content;
          if (typeof deltaContent === 'string' && deltaContent.length > 0) {
            yield deltaContent;
          }
        } catch {
          // Skip intermediate fragment
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Safe guard
    }
  }
}
