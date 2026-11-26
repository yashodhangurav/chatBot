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

export function serializeProject(doc) {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    name: doc.name,
    description: doc.description || '',
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export function serializeConversationSummary(doc, options = {}) {
  const projectDoc =
    doc.projectId && typeof doc.projectId === 'object' && doc.projectId.name
      ? doc.projectId
      : null;
  const projectId = projectDoc
    ? String(projectDoc._id)
    : doc.projectId
      ? String(doc.projectId)
      : null;
  const projectName = projectDoc
    ? projectDoc.name
    : typeof options.projectName === 'string'
      ? options.projectName
      : null;

  const isLocked = Boolean(doc.isLocked);
  const isUnlocked = isLocked ? Boolean(options.unlocked) : true;

  return {
    id: String(doc._id),
    userId: String(doc.userId),
    title: doc.title,
    selectedProvider: doc.provider,
    selectedModel: doc.selectedModel,
    chatMode: doc.chatMode,
    isArchived: Boolean(doc.isArchived),
    isPinned: Boolean(doc.isPinned),
    pinnedAt: doc.pinnedAt ? new Date(doc.pinnedAt).getTime() : null,
    isLocked,
    isUnlocked,
    isShared: Boolean(doc.shareToken),
    shareToken: doc.shareToken || null,
    sharedAt: doc.sharedAt ? new Date(doc.sharedAt).getTime() : null,
    projectId,
    projectName,
    lastMessageAt: new Date(doc.lastMessageAt || doc.updatedAt).getTime(),
    createdAt: new Date(doc.createdAt).getTime(),
    updatedAt: new Date(doc.updatedAt).getTime(),
  };
}

export function serializeAttachmentSummary(att) {
  const id = String(att.attachmentId || att.id || att._id || '');
  return {
    id,
    name: att.name,
    kind: att.kind || (String(att.mimeType || '').startsWith('image/') ? 'image' : 'file'),
    mimeType: att.mimeType,
    size: Number(att.size || 0),
    ...(typeof att.width === 'number' ? { width: att.width } : {}),
    ...(typeof att.height === 'number' ? { height: att.height } : {}),
    url: att.url || `/api/attachments/${id}/content`,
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
    ...(Array.isArray(doc.attachments) && doc.attachments.length > 0
      ? { attachments: doc.attachments.map(serializeAttachmentSummary) }
      : {}),
  };
}
