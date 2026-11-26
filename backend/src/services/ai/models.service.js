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
  return (process.env.OLLAMA_MODEL || 'gamma3:1b').trim();
}

export function getConfiguredModels() {
  return [
    {
      id: 'gemini',
      provider: 'gemini',
      name: 'Google Gemini',
      subtitle: 'Cloud AI · Google',
      model: getConfiguredGeminiModel(),
      type: 'Cloud AI',
      tag: 'Google',
    },
    {
      id: 'groq',
      provider: 'groq',
      name: 'Groq',
      subtitle: 'Fast AI · Groq',
      model: getConfiguredGroqModel(),
      type: 'Fast Cloud AI',
      tag: 'Groq',
    },
    {
      id: 'ollama',
      provider: 'ollama',
      name: 'Gamma 3.1B',
      subtitle: 'Local AI · Ollama',
      model: getConfiguredOllamaModel(),
      type: 'Local AI',
      tag: 'Ollama',
    },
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

  let allowedModel;
  if (providerStr === 'gemini') {
    allowedModel = getConfiguredGeminiModel();
  } else if (providerStr === 'groq') {
    allowedModel = getConfiguredGroqModel();
  } else {
    allowedModel = getConfiguredOllamaModel();
  }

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
