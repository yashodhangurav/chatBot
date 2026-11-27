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
  codebaseProjectId?: string | null;
  codebaseProjectName?: string | null;
  codebaseProjectMissing?: boolean;
  contextType?: 'general' | 'codebase';
  lastMessageAt?: number;
}

export type CodebaseProjectStatus =
  | 'queued'
  | 'downloading'
  | 'extracting'
  | 'scanning'
  | 'chunking'
  | 'embedding'
  | 'storing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'pending'
  | 'indexing'
  | 'ready';

export interface CodebaseProject {
  id: string;
  projectName: string;
  sourceType: 'zip' | 'github';
  repositoryUrl?: string | null;
  branch?: string | null;
  status: CodebaseProjectStatus;
  currentJobId?: string | null;
  currentStage?: string;
  statusMessage: string;
  languages: string[];
  frameworks: string[];
  dependencies: string[];
  entryPoints: string[];
  configFiles: string[];
  projectSummary: string;
  totalFiles: number;
  processedFiles?: number;
  skippedFiles?: number;
  failedFiles?: number;
  indexedFiles: number;
  totalChunks: number;
  totalEmbeddingOps?: number;
  generatedEmbeddings?: number;
  storedChunks?: number;
  failedBatches?: number;
  cancelRequested?: boolean;
  embeddingProvider: string;
  embeddingModel: string;
  vectorSearchMode: 'atlas_vector' | 'cosine_local' | 'lexical_fallback' | 'pending';
  indexingError?: string | null;
  lastProgressAt?: string | null;
  lastIndexedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CodebaseFileSummary {
  id: string;
  filePath: string;
  directory: string;
  language: string;
  sizeBytes: number;
  lineCount: number;
  indexingStatus: 'pending' | 'indexed' | 'skipped' | 'failed';
}

export interface CodebaseFileTreeNode {
  name: string;
  path: string;
  type: 'directory' | 'file';
  children?: CodebaseFileTreeNode[];
  language?: string;
  sizeBytes?: number;
  lineCount?: number;
}

export interface CodebaseFileDetail extends CodebaseFileSummary {
  content: string;
  imports: string[];
  symbols: Array<{ kind: string; name: string; line: number }>;
}

export interface CodebaseCitation {
  filePath: string;
  startLine: number;
  endLine: number;
}

export interface ChatApiRequestMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
  attachmentIds?: string[];
}

export interface ChatApiRequestBody {
  messages: ChatApiRequestMessage[];
  conversationId?: string;
  codebaseProjectId?: string | null;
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
