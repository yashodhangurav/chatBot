import { extractCleanErrorMessage, getGeminiClient } from '../ai/gemini.service.js';
import { getConfiguredOllamaBaseUrl } from '../ai/models.service.js';

function generateToolCallId(prefix = 'call') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function toGeminiContents(messages) {
  const systemParts = [];
  const contents = [];

  let i = 0;
  while (i < messages.length) {
    const msg = messages[i];

    if (msg.role === 'system') {
      systemParts.push(msg.content);
      i++;
      continue;
    }

    if (msg.role === 'user') {
      const parts = [];
      if (Array.isArray(msg.resolvedImages)) {
        for (const img of msg.resolvedImages) {
          if (img?.base64 && img?.mimeType) {
            parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
          }
        }
      }
      if (Array.isArray(msg.resolvedDocuments)) {
        for (const doc of msg.resolvedDocuments) {
          if (doc?.mimeType === 'application/pdf' && doc?.base64) {
            parts.push({ inlineData: { mimeType: 'application/pdf', data: doc.base64 } });
          }
        }
      }
      parts.push({ text: msg.content || 'Please analyze the attached content.' });
      contents.push({ role: 'user', parts });
      i++;
      continue;
    }

    if (msg.role === 'assistant') {
      if (Array.isArray(msg.rawParts) && msg.rawParts.length > 0) {
        contents.push({ role: 'model', parts: msg.rawParts });
      } else {
        const parts = [];
        if (msg.content && msg.content.trim() !== '') {
          parts.push({ text: msg.content });
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tc of msg.toolCalls) {
            parts.push({ functionCall: { id: tc.id, name: tc.name, args: tc.arguments } });
          }
        }
        if (parts.length > 0) contents.push({ role: 'model', parts });
      }
      i++;
      continue;
    }

    if (msg.role === 'tool') {
      const responseParts = [];
      while (i < messages.length && messages[i].role === 'tool') {
        const toolMsg = messages[i];
        responseParts.push({
          functionResponse: {
            id: toolMsg.toolCallId,
            name: toolMsg.name,
            response: { output: toolMsg.content },
          },
        });
        i++;
      }
      contents.push({ role: 'user', parts: responseParts });
      continue;
    }

    i++;
  }

  return {
    systemInstruction: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    contents,
  };
}

async function runGeminiAgentTurn(params) {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === '') {
    throw new Error('GEMINI_API_KEY is not configured on the backend server.');
  }

  const ai = getGeminiClient();
  const { systemInstruction, contents } = toGeminiContents(params.messages);
  const functionDeclarations = params.tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: tool.parametersJsonSchema,
  }));

  const maxRetries = 2;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (params.signal?.aborted) return { text: '', toolCalls: [], finishReason: 'stop' };

    try {
      const stream = await ai.models.generateContentStream({
        model: params.model,
        contents,
        config: {
          ...(systemInstruction ? { systemInstruction } : {}),
          tools: [{ functionDeclarations }],
        },
      });

      let fullText = '';
      const rawParts = [];
      const toolCalls = [];

      for await (const chunk of stream) {
        if (params.signal?.aborted) break;
        const parts = chunk.candidates?.[0]?.content?.parts || [];
        for (const part of parts) {
          rawParts.push(part);
          if (part.text && !part.thought) {
            fullText += part.text;
            params.onTextDelta?.(part.text);
          }
          if (part.functionCall && part.functionCall.name) {
            toolCalls.push({
              id: part.functionCall.id || generateToolCallId('gem'),
              name: part.functionCall.name,
              arguments: part.functionCall.args || {},
            });
          }
        }
      }

      return {
        text: fullText,
        toolCalls,
        rawAssistantParts: rawParts.length > 0 ? rawParts : undefined,
        finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.toLowerCase().includes('high demand') ||
        msg.toUpperCase().includes('UNAVAILABLE');
      if (isTransient && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 1000));
        continue;
      }
      break;
    }
  }

  throw new Error(extractCleanErrorMessage(lastError));
}

function toGroqMessages(messages) {
  return messages.map((msg) => {
    if (msg.role === 'system') return { role: 'system', content: msg.content };
    if (msg.role === 'user') {
      if (Array.isArray(msg.resolvedImages) && msg.resolvedImages.length > 0) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: msg.content || 'Please analyze the attached image(s).' },
            ...msg.resolvedImages
              .filter((img) => img?.base64 && img?.mimeType)
              .map((img) => ({
                type: 'image_url',
                image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
              })),
          ],
        };
      }
      return { role: 'user', content: msg.content };
    }
    if (msg.role === 'assistant') {
      const payload = { role: 'assistant', content: msg.content || null };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        payload.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments || {}),
          },
        }));
      }
      return payload;
    }
    return { role: 'tool', tool_call_id: msg.toolCallId, content: msg.content };
  });
}

function safeParseJsonObject(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

async function runGroqAgentTurn(params) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the backend server.');
  }

  const payload = JSON.stringify({
    model: params.model,
    messages: toGroqMessages(params.messages),
    tools: params.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parametersJsonSchema,
      },
    })),
    tool_choice: 'auto',
    stream: true,
  });

  let response = null;
  let lastFetchErr = null;
  let timedOutErr = false;
  const maxAttempts = 3;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (params.signal?.aborted) return { text: '', toolCalls: [], finishReason: 'stop' };

    const attemptController = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      attemptController.abort(new Error('GROQ_TIMEOUT'));
    }, 15000);
    const onExternalAbort = () => attemptController.abort(params.signal?.reason);
    params.signal?.addEventListener('abort', onExternalAbort);

    try {
      const candidate = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: payload,
        signal: attemptController.signal,
      });
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onExternalAbort);

      if ((candidate.status === 429 || candidate.status === 503) && attempt < maxAttempts - 1) {
        const retryAfterRaw = candidate.headers.get('retry-after') || '';
        const resetTokensRaw = candidate.headers.get('x-ratelimit-reset-tokens') || '';
        const parsedSec =
          parseFloat(retryAfterRaw) ||
          (resetTokensRaw.endsWith('s') ? parseFloat(resetTokensRaw.slice(0, -1)) : NaN);
        const delayMs =
          Number.isFinite(parsedSec) && parsedSec > 0
            ? Math.min(Math.ceil(parsedSec * 1000) + 400, 15000)
            : (attempt + 1) * 2500;
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }

      response = candidate;
      lastFetchErr = null;
      break;
    } catch (err) {
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onExternalAbort);
      timedOutErr = timedOut;
      if (params.signal?.aborted) return { text: '', toolCalls: [], finishReason: 'stop' };
      lastFetchErr = err;
      if (attempt < maxAttempts - 1 && !timedOut) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 600));
      } else if (timedOut) {
        break;
      }
    }
  }

  if (!response) {
    if (timedOutErr) {
      throw new Error('Connection to Groq API timed out. Please try again or switch models.');
    }
    const msg = lastFetchErr instanceof Error ? lastFetchErr.message : '';
    const detail = msg && !msg.toLowerCase().includes('fetch failed') ? ` (${msg})` : '';
    throw new Error(`Unable to connect to Groq API${detail}. Please try again or switch models.`);
  }

  if (!response.ok) {
    let errText = `Groq API error (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) errText = errJson.error.message;
    } catch {
      // ignore
    }
    if (response.status === 401) {
      throw new Error('Invalid Groq API key. Please check GROQ_API_KEY in backend/.env.');
    }
    if (response.status === 429) {
      throw new Error('Groq API rate limit exceeded. Please wait a moment and click Retry.');
    }
    throw new Error(errText.replaceAll(apiKey, '[REDACTED_API_KEY]'));
  }

  if (!response.body) {
    throw new Error('Groq agent response stream body is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  const accumulatedCalls = new Map();

  try {
    while (true) {
      if (params.signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') break;

        try {
          const parsed = JSON.parse(dataStr);
          const delta = parsed?.choices?.[0]?.delta;
          if (!delta) continue;

          if (typeof delta.content === 'string' && delta.content.length > 0) {
            fullText += delta.content;
            params.onTextDelta?.(delta.content);
          }

          if (Array.isArray(delta.tool_calls)) {
            for (const tcDelta of delta.tool_calls) {
              const idx = typeof tcDelta.index === 'number' ? tcDelta.index : 0;
              const existing = accumulatedCalls.get(idx) || {
                id: tcDelta.id || generateToolCallId('groq'),
                name: '',
                argumentsRaw: '',
              };
              if (tcDelta.id) existing.id = tcDelta.id;
              if (tcDelta.function?.name) existing.name += tcDelta.function.name;
              if (typeof tcDelta.function?.arguments === 'string') {
                existing.argumentsRaw += tcDelta.function.arguments;
              }
              accumulatedCalls.set(idx, existing);
            }
          }
        } catch {
          // Skip malformed fragment
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }

  const toolCalls = Array.from(accumulatedCalls.entries())
    .sort(([a], [b]) => a - b)
    .filter(([, entry]) => entry.name.trim() !== '')
    .map(([, entry]) => ({
      id: entry.id,
      name: entry.name.trim(),
      arguments: safeParseJsonObject(entry.argumentsRaw),
    }));

  return {
    text: fullText,
    toolCalls,
    finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
  };
}

function buildOllamaToolSystemSuffix(tools) {
  const toolDocs = tools
    .map(
      (t) =>
        `- ${t.name}: ${t.description}\n  Parameters JSON Schema: ${JSON.stringify(t.parametersJsonSchema)}`
    )
    .join('\n');

  return [
    '',
    '## Tool Calling Protocol',
    'You have access to the following workspace tools:',
    toolDocs,
    '',
    'To call a tool, output an exact block using <tool_call> tags like this:',
    '<tool_call>{"name": "tool_name", "arguments": {"arg": "value"}}</tool_call>',
    '',
    'Rules:',
    '- When you emit <tool_call>, wait for the [Tool Result] before claiming outputs or results.',
    '- Do not fabricate file contents or command results.',
    '- Once you have enough information to answer the user, respond directly in Markdown without <tool_call>.',
  ].join('\n');
}

function toOllamaMessages(messages, tools) {
  const systemAddon = buildOllamaToolSystemSuffix(tools);
  const formatted = [];
  let attachedSystem = false;

  for (const msg of messages) {
    if (msg.role === 'system') {
      formatted.push({ role: 'system', content: `${msg.content}\n${systemAddon}` });
      attachedSystem = true;
    } else if (msg.role === 'user') {
      const images = Array.isArray(msg.resolvedImages)
        ? msg.resolvedImages
            .map((img) => (typeof img?.base64 === 'string' ? img.base64.trim() : ''))
            .filter(Boolean)
        : [];
      const userEntry = {
        role: 'user',
        content: msg.content || 'Please analyze the attached image(s).',
      };
      if (images.length > 0) userEntry.images = images;
      formatted.push(userEntry);
    } else if (msg.role === 'assistant') {
      const callTags =
        msg.toolCalls && msg.toolCalls.length > 0
          ? msg.toolCalls
              .map(
                (tc) =>
                  `<tool_call>${JSON.stringify({ name: tc.name, arguments: tc.arguments })}</tool_call>`
              )
              .join('\n')
          : '';
      const combined = [msg.content?.trim(), callTags].filter(Boolean).join('\n');
      if (combined) formatted.push({ role: 'assistant', content: combined });
    } else if (msg.role === 'tool') {
      formatted.push({
        role: 'user',
        content: `[Tool Result for ${msg.name} (${msg.toolCallId})]:\n${msg.content}`,
      });
    }
  }

  if (!attachedSystem) {
    formatted.unshift({ role: 'system', content: systemAddon });
  }
  return formatted;
}

function extractOllamaToolCalls(rawText) {
  const toolCalls = [];
  const regex = /<tool_call>([\s\S]*?)<\/tool_call>/gi;

  const cleanText = rawText
    .replace(regex, (_match, jsonBody) => {
      try {
        const parsed = JSON.parse(jsonBody.trim());
        if (parsed && typeof parsed.name === 'string' && parsed.name.trim() !== '') {
          toolCalls.push({
            id: generateToolCallId('ollama'),
            name: parsed.name.trim(),
            arguments:
              parsed.arguments && typeof parsed.arguments === 'object' ? parsed.arguments : {},
          });
          return '';
        }
      } catch {
        // Leave unparseable content intact
      }
      return '';
    })
    .trim();

  return { cleanText, toolCalls };
}

async function runOllamaAgentTurn(params) {
  const baseUrl = getConfiguredOllamaBaseUrl();
  const formatted = toOllamaMessages(params.messages, params.tools);

  const connectController = new AbortController();
  const connectTimeout = setTimeout(() => {
    connectController.abort(new Error('OLLAMA_TIMEOUT'));
  }, 120000);

  const onUserAbort = () => connectController.abort(new Error('USER_ABORT'));
  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(connectTimeout);
      return { text: '', toolCalls: [], finishReason: 'stop' };
    }
    params.signal.addEventListener('abort', onUserAbort);
  }

  const requestBody = {
    model: params.model,
    messages: formatted,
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
    if (params.signal) params.signal.removeEventListener('abort', onUserAbort);
    if (params.signal?.aborted) return { text: '', toolCalls: [], finishReason: 'stop' };

    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('OLLAMA_TIMEOUT') || (err instanceof Error && err.name === 'TimeoutError')) {
      throw new Error(`Connection to Ollama timed out at ${baseUrl}. Ensure 'ollama serve' is running.`);
    }
    throw new Error(`Ollama is not running or unreachable at ${baseUrl}. Please start it by running 'ollama serve'.`);
  }

  if (!response.ok) {
    if (params.signal) params.signal.removeEventListener('abort', onUserAbort);
    let detail = '';
    try {
      const j = await response.json();
      detail = j?.error || '';
    } catch {
      // ignore
    }
    throw new Error(detail || `Ollama returned HTTP error ${response.status}.`);
  }

  if (!response.body) {
    if (params.signal) params.signal.removeEventListener('abort', onUserAbort);
    throw new Error('Ollama agent response body is empty.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let lineBuffer = '';
  let rawModelOutput = '';
  let streamedLength = 0;

  try {
    while (true) {
      if (params.signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;

      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split('\n');
      lineBuffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.error) throw new Error(String(parsed.error));

          const chunkText = parsed?.message?.content;
          if (typeof chunkText === 'string' && chunkText.length > 0) {
            rawModelOutput += chunkText;
            const tagStart = rawModelOutput.indexOf('<tool_call');
            const safeEnd = tagStart === -1 ? Math.max(0, rawModelOutput.length - 10) : tagStart;
            if (safeEnd > streamedLength) {
              const delta = rawModelOutput.slice(streamedLength, safeEnd);
              streamedLength = safeEnd;
              params.onTextDelta?.(delta);
            }
          }
          if (parsed?.done === true) break;
        } catch (err) {
          if (err instanceof Error && !err.message.includes('JSON')) {
            throw err;
          }
        }
      }
    }
  } finally {
    if (params.signal) params.signal.removeEventListener('abort', onUserAbort);
    try {
      reader.releaseLock();
    } catch {
      // safe guard
    }
  }

  const { cleanText, toolCalls } = extractOllamaToolCalls(rawModelOutput);
  if (toolCalls.length === 0 && rawModelOutput.length > streamedLength) {
    params.onTextDelta?.(rawModelOutput.slice(streamedLength));
  } else if (toolCalls.length > 0 && cleanText.length > streamedLength) {
    params.onTextDelta?.(cleanText.slice(streamedLength));
  }

  return {
    text: cleanText,
    toolCalls,
    finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
  };
}

export async function runAgentModelTurn(params) {
  if (params.provider === 'gemini') return runGeminiAgentTurn(params);
  if (params.provider === 'groq') return runGroqAgentTurn(params);
  return runOllamaAgentTurn(params);
}
