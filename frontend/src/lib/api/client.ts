import {
  AiModelInfo,
  AiProvider,
  ChatApiRequestMessage,
  ChatAttachment,
  ChatMessageItem,
  CodebaseCitation,
  CodebaseFileDetail,
  CodebaseFileSummary,
  CodebaseFileTreeNode,
  CodebaseProject,
  Conversation,
  ModelCapabilities,
  ProjectItem,
} from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { SafeUserDTO } from '@/types/user';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api'
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function buildApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}`;
}

function buildRequestHeaders(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  const method = (init.method || 'GET').toUpperCase();
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && !headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  return headers;
}

export async function apiRawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(buildApiUrl(path), {
    ...init,
    headers: buildRequestHeaders(init),
    credentials: 'include',
    cache: init.cache ?? 'no-store',
  });
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiRawFetch(path, init);

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const retryAfter = Number(res.headers.get('retry-after') || '');
    const msg =
      typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error
        : `Request failed (${res.status})`;
    throw new ApiClientError(
      res.status,
      msg,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
    );
  }

  return payload as T;
}

export const apiAuth = {
  login: (body: { email: string; password: string }) =>
    apiRequest<{ user: SafeUserDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<{ user: SafeUserDTO }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  logout: () =>
    apiRequest<{ success: boolean }>('/auth/logout', {
      method: 'POST',
    }),

  me: () => apiRequest<{ user: SafeUserDTO }>('/auth/me'),

  forgotPassword: (body: { email: string }) =>
    apiRequest<{ message: string; deliveryMode?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  resetPassword: (body: { token: string; password: string }) =>
    apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const apiUsers = {
  getProfile: () => apiRequest<{ user: SafeUserDTO }>('/users/profile'),

  updateProfile: (body: {
    name?: string;
    avatar?: string;
    preferences?: Record<string, unknown>;
  }) =>
    apiRequest<{ user: SafeUserDTO }>('/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/users/password', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteAccount: (body: { password: string; confirmation: 'DELETE' }) =>
    apiRequest<{ success: boolean }>('/users/account', {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
};

export interface PaginationMeta {
  hasMore: boolean;
  nextCursor: string | null;
}

export const apiConversations = {
  list: (params: {
    limit?: number;
    archived?: boolean;
    search?: string;
    cursor?: string;
    projectId?: string;
    codebaseProjectId?: string;
  }) => {
    const query = new URLSearchParams({
      limit: String(params.limit ?? 25),
      archived: params.archived ? 'true' : 'false',
    });
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.cursor) query.set('cursor', params.cursor);
    if (params.projectId) query.set('projectId', params.projectId);
    if (params.codebaseProjectId) query.set('codebaseProjectId', params.codebaseProjectId);
    return apiRawFetch(`/conversations?${query.toString()}`);
  },

  create: (body: {
    title?: string;
    provider?: AiProvider;
    model?: string;
    chatMode?: ChatMode;
    projectId?: string | null;
    codebaseProjectId?: string | null;
  }) =>
    apiRawFetch('/conversations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getById: (id: string, limit = 50) =>
    apiRawFetch(`/conversations/${id}?limit=${limit}`),

  update: (
    id: string,
    body: {
      title?: string;
      isArchived?: boolean;
      isPinned?: boolean;
      projectId?: string | null;
      codebaseProjectId?: string | null;
      provider?: AiProvider;
      model?: string;
      chatMode?: ChatMode;
    }
  ) =>
    apiRawFetch(`/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  delete: (id: string) =>
    apiRawFetch(`/conversations/${id}`, {
      method: 'DELETE',
    }),

  clearAll: () =>
    apiRawFetch('/conversations', {
      method: 'DELETE',
    }),

  share: (id: string, regenerate = false) =>
    apiRawFetch(`/conversations/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ regenerate }),
    }),

  unshare: (id: string) =>
    apiRawFetch(`/conversations/${id}/share`, {
      method: 'DELETE',
    }),

  lock: (id: string, passcode: string) =>
    apiRawFetch(`/conversations/${id}/lock`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  unlock: (id: string, passcode: string) =>
    apiRawFetch(`/conversations/${id}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  relock: (id: string) =>
    apiRawFetch(`/conversations/${id}/relock`, {
      method: 'POST',
    }),

  removeLock: (id: string, passcode: string) =>
    apiRawFetch(`/conversations/${id}/lock/remove`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getOlderMessages: (conversationId: string, beforeCursor: string, limit = 50) =>
    apiRawFetch(
      `/conversations/${conversationId}/messages?limit=${limit}&before=${encodeURIComponent(beforeCursor)}`
    ),
};

export const apiProjects = {
  list: () => apiRawFetch('/projects'),

  create: (body: { name: string; description?: string }) =>
    apiRawFetch('/projects', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  update: (id: string, body: { name?: string; description?: string }) =>
    apiRawFetch(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  delete: (id: string) =>
    apiRawFetch(`/projects/${id}`, {
      method: 'DELETE',
    }),
};

export const apiAttachments = {
  upload: (files: File[], conversationId?: string | null) => {
    const formData = new FormData();
    if (conversationId) {
      formData.set('conversationId', conversationId);
    }
    for (const file of files) {
      formData.append('files', file, file.name);
    }
    return fetch(buildApiUrl('/attachments'), {
      method: 'POST',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: formData,
      credentials: 'include',
      cache: 'no-store',
    });
  },
};

export const apiShare = {
  getByToken: (token: string) => apiRawFetch(`/share/${encodeURIComponent(token)}`),
};

export const apiAi = {
  getModels: () => apiRawFetch('/models'),

  getModelsList: () => apiRequest<{ models: AiModelInfo[] }>('/models'),

  getWorkspace: () => apiRawFetch('/workspace'),

  streamChat: (
    body: {
      provider: AiProvider;
      model: string;
      messages: ChatApiRequestMessage[];
      conversationId?: string;
      codebaseProjectId?: string | null;
    },
    signal?: AbortSignal
  ) =>
    apiRawFetch('/chat', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),

  streamAgent: (
    body: {
      provider: AiProvider;
      model: string;
      messages: ChatApiRequestMessage[];
      conversationId?: string;
    },
    signal?: AbortSignal
  ) =>
    apiRawFetch('/agent', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),

  approveAgent: (
    body: {
      runId: string;
      approvalId: string;
      decision: 'approve' | 'reject';
      note?: string;
    },
    signal?: AbortSignal
  ) =>
    apiRawFetch('/agent/approve', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),
};

export const apiCodebase = {
  uploadZip: (file: File, projectName?: string) => {
    const formData = new FormData();
    formData.append('archive', file, file.name);
    if (projectName && projectName.trim()) {
      formData.set('projectName', projectName.trim());
    }
    return fetch(buildApiUrl('/codebase/upload'), {
      method: 'POST',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: formData,
      credentials: 'include',
      cache: 'no-store',
    });
  },

  connectGithub: (body: { repositoryUrl: string; projectName?: string; branch?: string }) =>
    apiRawFetch('/codebase/github', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listProjects: () => apiRequest<{ projects: CodebaseProject[] }>('/codebase/projects'),

  listProjectsRaw: () => apiRawFetch('/codebase/projects'),

  getProject: (projectId: string) =>
    apiRequest<{ project: CodebaseProject }>(`/codebase/projects/${projectId}`),

  getFiles: (projectId: string, search?: string) => {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest<{
      files: CodebaseFileSummary[];
      tree: CodebaseFileTreeNode[];
      totalCount: number;
    }>(`/codebase/projects/${projectId}/files${query}`);
  },

  getFileContent: (projectId: string, filePath: string) =>
    apiRequest<{ file: CodebaseFileDetail }>(
      `/codebase/projects/${projectId}/files?filePath=${encodeURIComponent(filePath)}`
    ),

  getStatus: (projectId: string) =>
    apiRequest<{
      project: CodebaseProject;
      indexingActive: boolean;
      stalled?: boolean;
      embeddingHealth: {
        available: boolean;
        provider: string;
        model: string;
        dimensions?: number | null;
        reason: string;
      };
      atlasVectorSearch: {
        enabled: boolean;
        indexName: string;
        modeActive: string;
        setupGuide?: unknown;
      };
    }>(`/codebase/projects/${projectId}/status`),

  reindex: (projectId: string) =>
    apiRawFetch(`/codebase/projects/${projectId}/index`, {
      method: 'POST',
    }),

  cancel: (projectId: string) =>
    apiRawFetch(`/codebase/projects/${projectId}/cancel`, {
      method: 'POST',
    }),

  deleteProject: (projectId: string) =>
    apiRawFetch(`/codebase/projects/${projectId}`, {
      method: 'DELETE',
    }),

  streamChat: (
    projectId: string,
    body: {
      provider: AiProvider;
      model: string;
      messages: ChatApiRequestMessage[];
      conversationId?: string;
      selectedFilePath?: string | null;
      saveMessages?: boolean;
      createConversationIfMissing?: boolean;
    },
    signal?: AbortSignal
  ) =>
    apiRawFetch(`/codebase/projects/${projectId}/chat`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),
};

export type {
  Conversation,
  ChatMessageItem,
  ProjectItem,
  ChatAttachment,
  ModelCapabilities,
  CodebaseProject,
  CodebaseFileSummary,
  CodebaseFileTreeNode,
  CodebaseFileDetail,
  CodebaseCitation,
};
