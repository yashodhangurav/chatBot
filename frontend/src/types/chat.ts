import { AgentExecutionState, ChatMode } from './agent';

export type MessageRole = 'user' | 'assistant';

export type AiProvider = 'gemini' | 'groq' | 'ollama';

export type ModelAvailabilityStatus = 'available' | 'offline' | 'not_configured';

export interface ModelCapabilities {
  modelName: string;
  provider: AiProvider;
  localOrCloud: 'local' | 'cloud';
  supportsStreaming: boolean;
  supportsImages: boolean;
  supportsVision: boolean;
  supportsTools: boolean;
  contextLength?: number | null;
}

export interface ChatAttachment {
  id: string;
  name: string;
  kind: 'image' | 'code' | 'document' | 'file';
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  url: string;
}

export interface AiModelInfo {
  id: string;
  provider: AiProvider;
  name: string;
  subtitle: string;
  model: string;
  type: 'Cloud AI' | 'Fast Cloud AI' | 'Local AI';
  tag: string;
  status: ModelAvailabilityStatus;
  statusMessage?: string;
  capabilities?: ModelCapabilities;
}

export interface ChatMessageItem {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  status?: 'sending' | 'complete' | 'error';
  provider?: AiProvider;
  model?: string;
  mode?: ChatMode;
  agentData?: AgentExecutionState;
  attachments?: ChatAttachment[];
  isNew?: boolean;
}

export type Message = ChatMessageItem;

export interface ProjectItem {
  id: string;
  name: string;
  description?: string;
  conversationCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessageItem[];
  createdAt: number;
  updatedAt: number;
  selectedProvider?: AiProvider;
  selectedModel?: string;
  chatMode?: ChatMode;
  isArchived?: boolean;
  isPinned?: boolean;
  pinnedAt?: number | null;
  isLocked?: boolean;
  isUnlocked?: boolean;
  isShared?: boolean;
  shareToken?: string | null;
  sharedAt?: number | null;
  projectId?: string | null;
  projectName?: string | null;
  lastMessageAt?: number;
}

export interface ChatApiRequestMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
  attachmentIds?: string[];
}

export interface ChatApiRequestBody {
  messages: ChatApiRequestMessage[];
  conversationId?: string;
  systemInstruction?: string;
  provider?: AiProvider;
  model?: string;
  saveMessages?: boolean;
  createConversationIfMissing?: boolean;
}

export interface ChatApiResponse {
  reply?: string;
  error?: string;
}
