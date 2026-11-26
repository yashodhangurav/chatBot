import { getConfiguredModels, validateProviderAndModel } from './models.service.js';
import { streamGeminiResponse } from './gemini.service.js';
import { streamGroqResponse } from './groq.service.js';
import { checkOllamaAvailability, streamOllamaResponse } from './ollama.service.js';

export async function executeProviderStream(request) {
  const { provider, model } = validateProviderAndModel(request.provider, request.model);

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
  const configured = getConfiguredModels();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '');
  const hasGroqKey = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim() !== '');
  const ollamaCheck = await checkOllamaAvailability();

  return configured.map((item) => {
    if (item.provider === 'gemini') {
      return {
        ...item,
        status: hasGeminiKey ? 'available' : 'not_configured',
        statusMessage: hasGeminiKey ? 'API configured' : 'Missing GEMINI_API_KEY',
      };
    }

    if (item.provider === 'groq') {
      return {
        ...item,
        status: hasGroqKey ? 'available' : 'not_configured',
        statusMessage: hasGroqKey ? 'API configured' : 'Missing GROQ_API_KEY',
      };
    }

    return {
      ...item,
      status: ollamaCheck.status,
      statusMessage: ollamaCheck.message,
    };
  });
}
