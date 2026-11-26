export function deriveConversationTitle(firstPrompt) {
  const cleaned = String(firstPrompt || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 48).trimEnd()}...`;
}

export function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    avatar: user.avatar || undefined,
    role: user.role,
    isEmailVerified: Boolean(user.isEmailVerified),
    authProvider: user.authProvider,
    preferences: {
      theme: user.preferences?.theme || 'system',
      preferredProvider: user.preferences?.preferredProvider || 'gemini',
      preferredModel: user.preferences?.preferredModel || 'gemini-2.5-flash',
      preferredChatMode: user.preferences?.preferredChatMode || 'ask',
      voiceLanguage: user.preferences?.voiceLanguage || 'en-IN',
      speechRate: typeof user.preferences?.speechRate === 'number' ? user.preferences.speechRate : 1.0,
      autoSpeak: Boolean(user.preferences?.autoSpeak),
    },
    lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : undefined,
    createdAt: new Date(user.createdAt).toISOString(),
    updatedAt: new Date(user.updatedAt).toISOString(),
  };
}

export function serializeConversationSummary(doc) {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    title: doc.title,
    selectedProvider: doc.provider,
    selectedModel: doc.selectedModel,
    chatMode: doc.chatMode,
    isArchived: Boolean(doc.isArchived),
    lastMessageAt: new Date(doc.lastMessageAt || doc.updatedAt).getTime(),
    createdAt: new Date(doc.createdAt).getTime(),
    updatedAt: new Date(doc.updatedAt).getTime(),
  };
}

export function serializeMessage(doc) {
  return {
    id: String(doc._id),
    role: doc.role === 'assistant' ? 'assistant' : 'user',
    content: doc.content,
    createdAt: new Date(doc.createdAt).getTime(),
    status: 'complete',
    provider: doc.provider,
    model: doc.model,
    mode: doc.mode,
    agentData: doc.agentData,
  };
}
