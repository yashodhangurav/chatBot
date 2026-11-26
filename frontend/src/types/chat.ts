import { AgentExecutionState, ChatMode } from './agent';

export type MessageRole = 'user' | 'assistant';

export type AiProvider = 'gemini' | 'groq' | 'ollama';

export type ModelAvailabilityStatus = 'available' | 'offline' | 'not_configured';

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
  isNew?: boolean;
}

export type Message = ChatMessageItem;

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
  lastMessageAt?: number;
}

export interface ChatApiRequestMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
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
