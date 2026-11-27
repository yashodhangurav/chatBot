import { GoogleGenAI } from '@google/genai';
import { getConfiguredGeminiModel } from './models.service.js';

let geminiClientInstance = null;

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error(
      'GEMINI_API_KEY environment variable is not configured on the backend server.'
    );
  }

  if (!geminiClientInstance) {
    geminiClientInstance = new GoogleGenAI({
      apiKey: apiKey.trim(),
      apiVersion: 'v1beta',
    });
  }
  return geminiClientInstance;
}

export function formatConversationForGemini(messages) {
  const formatted = [];
  const validMessages = (messages || []).filter((m) => {
    if (!m) return false;
    const hasText = typeof m.content === 'string' && m.content.trim() !== '';
    const hasMedia =
      (Array.isArray(m.resolvedImages) && m.resolvedImages.length > 0) ||
      (Array.isArray(m.resolvedDocuments) && m.resolvedDocuments.length > 0);
    return hasText || hasMedia;
  });

  const firstUserIdx = validMessages.findIndex(
    (m) => m.role === 'user' || m.role === 'client'
  );
  if (firstUserIdx === -1) {
    return [];
  }

  const slice = validMessages.slice(firstUserIdx);
  for (const msg of slice) {
    const role = msg.role === 'model' || msg.role === 'assistant' ? 'model' : 'user';
    const parts = [];

    if (role === 'user' && Array.isArray(msg.resolvedImages)) {
      for (const img of msg.resolvedImages) {
        if (img?.base64 && img?.mimeType) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64,
            },
          });
        }
      }
    }

    if (role === 'user' && Array.isArray(msg.resolvedDocuments)) {
      for (const doc of msg.resolvedDocuments) {
        if (doc?.mimeType === 'application/pdf' && doc?.base64) {
          parts.push({
            inlineData: {
              mimeType: 'application/pdf',
              data: doc.base64,
            },
          });
        }
      }
    }

    if (typeof msg.content === 'string' && msg.content.trim() !== '') {
      parts.push({ text: msg.content.trim() });
    } else if (parts.length > 0) {
      parts.push({ text: 'Please analyze the attached file(s).' });
    }

    if (parts.length === 0) continue;

    const last = formatted[formatted.length - 1];
    if (parts.length === 1 && parts[0].text && typeof msg.content === 'string' && msg.content.trim() !== '') {
      if (last && last.role === role) {
        last.parts.push({ text: msg.content.trim() });
      } else {
        formatted.push({ role, parts: [{ text: msg.content.trim() }] });
      }
      continue;
    }

    if (last && last.role === role) {
      last.parts.push(...parts);
    } else {
      formatted.push({ role, parts });
    }
  }

  return formatted;
}

export function sanitizeGeminiErrorMessage(errorText) {
  const apiKey = process.env.GEMINI_API_KEY;
  let sanitized = String(errorText || '');
  if (apiKey && apiKey.length > 5) {
    sanitized = sanitized.replaceAll(apiKey, '[REDACTED_API_KEY]');
  }
  return sanitized;
}

export function extractCleanErrorMessage(rawError) {
  let message = rawError instanceof Error ? rawError.message : String(rawError);

  for (let depth = 0; depth < 4; depth++) {
    try {
      const trimmed = message.trim();
      if (
        (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'))
      ) {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') {
          if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) {
            message = parsed.error.message;
            continue;
          }
          if (parsed.error && typeof parsed.error === 'string') {
            message = parsed.error;
            continue;
          }
          if (parsed.message && typeof parsed.message === 'string') {
            message = parsed.message;
            continue;
          }
        }
      }
    } catch {
      break;
    }
  }

  const lower = message.toLowerCase();

  if (message.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
    return 'The Gemini model is currently experiencing high demand. Please wait a moment and click Retry.';
  }
  if (message.includes('429') || lower.includes('quota') || message.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API rate limit or quota exceeded. Please wait a moment and try again.';
  }
  if (message.includes('400') && lower.includes('api_key')) {
    return 'Invalid Gemini API key. Please check GEMINI_API_KEY in backend/.env.';
  }
  if (message.includes('403') || message.includes('PERMISSION_DENIED')) {
    return 'Permission denied by Gemini API. Please verify your API key and permissions.';
  }
  if (message.includes('404') || lower.includes('not found')) {
    return 'The requested Gemini model is not found or is currently unavailable.';
  }

  return sanitizeGeminiErrorMessage(message);
}

export async function generateChatStream(messages, options = {}) {
  const ai = getGeminiClient();
  const primaryModel = options.model || getConfiguredGeminiModel();
  const contents = formatConversationForGemini(messages);

  if (contents.length === 0) {
    throw new Error('No valid user messages found to send to Gemini.');
  }

  const config = {};
  if (options.systemInstruction && options.systemInstruction.trim() !== '') {
    config.systemInstruction = options.systemInstruction.trim();
  }

  const maxRetries = 2;
  let lastError;
  let fallbackInlineSystem = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('Request cancelled.');
    }

    let requestContents = contents;
    let requestConfig = { ...config };
    if (fallbackInlineSystem && config.systemInstruction) {
      delete requestConfig.systemInstruction;
      requestContents = contents.map((item, idx) => {
        if (idx === 0 && item.role === 'user') {
          return {
            ...item,
            parts: [
              { text: `System Instructions:\n${config.systemInstruction}\n\nUser Question:\n` },
              ...(item.parts || []),
            ],
          };
        }
        return item;
      });
    }

    try {
      const stream = await ai.models.generateContentStream({
        model: primaryModel,
        contents: requestContents,
        ...(Object.keys(requestConfig).length > 0 ? { config: requestConfig } : {}),
      });
      return stream;
    } catch (err) {
      lastError = err;
      const rawMsg = err instanceof Error ? err.message : String(err);

      if (
        !fallbackInlineSystem &&
        config.systemInstruction &&
        /developer instruction is not enabled|system_instruction/i.test(rawMsg)
      ) {
        fallbackInlineSystem = true;
        continue;
      }

      const isTransient =
        rawMsg.includes('503') ||
        rawMsg.toLowerCase().includes('high demand') ||
        rawMsg.includes('UNAVAILABLE');

      if (isTransient && attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 1000));
        continue;
      }
      break;
    }
  }

  throw new Error(extractCleanErrorMessage(lastError));
}

export async function* streamGeminiResponse(messages, options = {}) {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === '') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const model = options.model || getConfiguredGeminiModel();
  const geminiStream = await generateChatStream(messages, {
    model,
    systemInstruction: options.systemInstruction,
  });

  for await (const chunk of geminiStream) {
    if (options.signal?.aborted) break;
    const text = chunk.text;
    if (text) yield text;
  }
}
