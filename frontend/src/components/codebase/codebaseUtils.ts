import {
  AiProvider,
  CodebaseCitation,
  CodebaseFileTreeNode,
  CodebaseProject,
  CodebaseProjectStatus,
} from '@/types/chat';

export interface WorkspaceChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: AiProvider;
  model?: string;
  citations?: CodebaseCitation[];
  searchMode?: string | null;
  status?: 'sending' | 'complete' | 'error';
}

export const STARTER_PROMPTS = [
  {
    label: 'Explain Architecture',
    prompt:
      'Explain this project overall architecture, main tech stack, entry points, and how directories connect.',
  },
  {
    label: 'Trace Dependencies',
    prompt:
      'Analyze key internal module dependencies and identify which files would be impacted if core authentication or API files change.',
  },
  {
    label: 'Find Bugs & Risks',
    prompt:
      'Inspect the codebase for potential bugs, edge cases, missing error handling, or security risks with exact file and line citations.',
  },
  {
    label: 'Generate Docs',
    prompt:
      'Generate clear developer onboarding documentation covering project structure, setup configuration, and main routes or components.',
  },
];

const ACTIVE_PROJECT_STATUSES = new Set<CodebaseProjectStatus>([
  'queued',
  'downloading',
  'extracting',
  'scanning',
  'chunking',
  'embedding',
  'storing',
  'pending',
  'indexing',
]);

export function isProjectActiveStatus(status?: CodebaseProjectStatus | null): boolean {
  return Boolean(status && ACTIVE_PROJECT_STATUSES.has(status));
}

export function isProjectCompletedStatus(status?: CodebaseProjectStatus | null): boolean {
  return status === 'completed' || status === 'ready';
}

export function vectorModeLabel(mode: CodebaseProject['vectorSearchMode']): string {
  if (mode === 'atlas_vector') return 'Atlas Vector Search + Hybrid';
  if (mode === 'cosine_local') return 'Semantic Vectors (Ollama + Local Cosine Hybrid)';
  if (mode === 'lexical_fallback') return 'Lexical & Symbol Index Fallback';
  return 'Indexing Embeddings';
}

export function formatRelativeDate(iso?: string | null): string {
  if (!iso) return 'Not indexed yet';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Unknown';
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function createClientMsgId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Recursively filters a pre-built file tree by case-insensitive substring query
 * cleanly on the client without network roundtrips or full-tree re-fetches.
 */
export function filterFileTreeNodes(
  nodes: CodebaseFileTreeNode[],
  lowerQuery: string
): CodebaseFileTreeNode[] {
  if (!lowerQuery) return nodes;

  const filtered: CodebaseFileTreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') {
      if (node.path.toLowerCase().includes(lowerQuery)) {
        filtered.push(node);
      }
      continue;
    }

    const matchingChildren = node.children
      ? filterFileTreeNodes(node.children, lowerQuery)
      : [];

    if (matchingChildren.length > 0 || node.path.toLowerCase().includes(lowerQuery)) {
      filtered.push({
        ...node,
        children: matchingChildren,
      });
    }
  }
  return filtered;
}
