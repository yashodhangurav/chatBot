'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  AiModelInfo,
  AiProvider,
  ChatApiRequestMessage,
  ChatMessageItem,
  Conversation,
} from '@/types/chat';
import {
  AgentExecutionState,
  AgentStreamEvent,
  ChatMode,
} from '@/types/agent';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import { apiAi, apiAuth, apiConversations, apiUsers } from '@/lib/api/client';
import { useTheme } from '@/components/providers/ThemeProvider';

export interface WorkspaceSummaryInfo {
  workspaceName: string;
  packageName?: string;
  gitBranch?: string;
  gitStatusSummary?: string;
  tools: string[];
}

function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function generateConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 48) {
    return cleaned;
  }
  return `${cleaned.slice(0, 48).trim()}...`;
}

function cleanDisplayError(msg: string): string {
  let text = msg;
  for (let i = 0; i < 4; i++) {
    try {
      const trimmed = text.trim();
      if (
        (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'))
      ) {
        const parsed = JSON.parse(trimmed);
        if (parsed.error?.message) {
          text = parsed.error.message;
          continue;
        }
        if (parsed.error && typeof parsed.error === 'string') {
          text = parsed.error;
          continue;
        }
        if (parsed.message) {
          text = parsed.message;
          continue;
        }
      }
    } catch {
      break;
    }
  }

  const lower = text.toLowerCase();

  if (lower.includes('ollama') || lower.includes('gamma3:1b')) {
    return text;
  }
  if (lower.includes('groq')) {
    return text;
  }
  if (text.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
    return text.includes('Database')
      ? text
      : 'The AI or database service is temporarily unavailable. Please click Retry.';
  }
  if (
    text.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted')
  ) {
    return 'API quota or rate limit exceeded. Please wait a moment and click Retry.';
  }
  if (
    (lower.includes('api key') || lower.includes('api_key')) &&
    (lower.includes('invalid') || lower.includes('not valid'))
  ) {
    return 'Invalid AI provider API key. Please check your environment configuration.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('load failed')
  ) {
    return 'Network connection lost. Please check your internet connection and click Retry.';
  }

  return text;
}

let navigateToLoginHandler: (() => void) | null = null;

function handleUnauthorizedResponse(res: Response): boolean {
  if (res.status === 401 && typeof window !== 'undefined') {
    if (navigateToLoginHandler) {
      navigateToLoginHandler();
    }
    return true;
  }
  return false;
}

export interface UseChatOptions {
  initialUser?: SafeUserDTO | null;
  onAssistantResponseComplete?: (message: ChatMessageItem) => void;
}

export function useChat(options?: UseChatOptions) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const initialPrefs = options?.initialUser?.preferences;

  useEffect(() => {
    navigateToLoginHandler = () => {
      router.replace('/login');
      router.refresh();
    };
    return () => {
      navigateToLoginHandler = null;
    };
  }, [router]);

  const [user, setUser] = useState<SafeUserDTO | null>(options?.initialUser ?? null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);

  // Pagination, search, and archive filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [conversationsHasMore, setConversationsHasMore] = useState<boolean>(false);
  const [conversationsNextCursor, setConversationsNextCursor] = useState<string | null>(null);
  const [isLoadingMoreConversations, setIsLoadingMoreConversations] = useState<boolean>(false);

  const [messagesPaginationMap, setMessagesPaginationMap] = useState<
    Record<string, { hasMore: boolean; nextCursor: string | null }>
  >({});
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState<boolean>(false);

  const [models, setModels] = useState<AiModelInfo[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(true);
  const [defaultProvider, setDefaultProvider] = useState<AiProvider>(
    initialPrefs?.preferredProvider || 'gemini'
  );
  const [defaultModel, setDefaultModel] = useState<string>(
    initialPrefs?.preferredModel || 'gemini-2.5-flash'
  );
  const [defaultChatMode, setDefaultChatMode] = useState<ChatMode>(
    initialPrefs?.preferredChatMode || 'ask'
  );
  const [workspaceInfo, setWorkspaceInfo] = useState<WorkspaceSummaryInfo | null>(null);

  const onResponseCompleteRef = useRef(options?.onAssistantResponseComplete);
  useEffect(() => {
    onResponseCompleteRef.current = options?.onAssistantResponseComplete;
  }, [options?.onAssistantResponseComplete]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef<boolean>(false);
  const defaultModelRef = useRef<string>(defaultModel);
  useEffect(() => {
    defaultModelRef.current = defaultModel;
  }, [defaultModel]);

  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const conversationsRef = useRef(conversations);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Seed user's persisted DB theme into centralized ThemeProvider only when no local preference override exists
  useEffect(() => {
    const theme = initialPrefs?.theme;
    if (!theme || typeof window === 'undefined') return;
    try {
      const existing =
        localStorage.getItem('yindra_theme') || localStorage.getItem('gemini_chat_theme');
      if (!existing) {
        setTheme(theme);
      }
    } catch {
      // Safe fallback
    }
  }, [initialPrefs?.theme, setTheme]);

  const applyFetchedModels = useCallback((fetchedModels: AiModelInfo[]) => {
    setModels(fetchedModels);
    if (fetchedModels.length > 0) {
      const exists = fetchedModels.some((m) => m.model === defaultModelRef.current);
      if (!exists) {
        const preferred =
          fetchedModels.find((m) => m.status === 'available') || fetchedModels[0];
        setDefaultProvider(preferred.provider);
        setDefaultModel(preferred.model);
      }
    }
  }, []);

  const refreshModels = useCallback(async () => {
    setIsLoadingModels(true);
    try {
      const res = await apiAi.getModels();
      if (handleUnauthorizedResponse(res)) return;
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.models)) {
        applyFetchedModels(data.models as AiModelInfo[]);
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setIsLoadingModels(false);
    }
  }, [applyFetchedModels]);

  // Load models & workspace summary independently on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) setIsLoadingModels(true);

      const loadModels = async (attempt = 0): Promise<void> => {
        try {
          const modelsRes = await apiAi.getModels();
          if (handleUnauthorizedResponse(modelsRes)) return;
          if (modelsRes.ok) {
            const data = await modelsRes.json();
            if (!cancelled && Array.isArray(data?.models)) {
              applyFetchedModels(data.models as AiModelInfo[]);
              return;
            }
          }
          if (attempt === 0 && !cancelled) {
            await new Promise((r) => setTimeout(r, 700));
            if (!cancelled) await loadModels(1);
          }
        } catch {
          if (attempt === 0 && !cancelled) {
            await new Promise((r) => setTimeout(r, 700));
            if (!cancelled) await loadModels(1);
          }
        }
      };

      const loadWorkspace = async () => {
        try {
          const wsRes = await apiAi.getWorkspace();
          if (handleUnauthorizedResponse(wsRes)) return;
          if (!cancelled && wsRes.ok) {
            const wsData = await wsRes.json();
            if (!cancelled && wsData?.workspaceName) {
              setWorkspaceInfo(wsData as WorkspaceSummaryInfo);
            }
          }
        } catch {
          // Non-blocking workspace summary
        }
      };

      await Promise.allSettled([loadModels(), loadWorkspace()]);
      if (!cancelled) {
        setIsLoadingModels(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyFetchedModels]);

  // Fetch single conversation's messages from backend
  const loadConversationDetails = useCallback(async (conversationId: string) => {
    setIsLoadingMessages(true);
    try {
      const res = await apiConversations.getById(conversationId, 50);
      if (handleUnauthorizedResponse(res)) return;
      if (!res.ok) return;

      const data = await res.json();
      const fetchedMessages = Array.isArray(data?.messages)
        ? (data.messages as ChatMessageItem[])
        : [];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                ...(data.conversation || {}),
                messages: fetchedMessages,
              }
            : c
        )
      );

      setMessagesPaginationMap((prev) => ({
        ...prev,
        [conversationId]: {
          hasMore: Boolean(data?.pagination?.hasMore),
          nextCursor: data?.pagination?.nextCursor || null,
        },
      }));
    } catch {
      // Non-blocking load fallback
    } finally {
      setIsLoadingMessages(false);
    }
  }, []);

  // Load conversations list from MongoDB (with debounced search + archive filter)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await apiConversations.list({
          limit: 25,
          archived: showArchived,
          search: searchQuery,
        });
        if (handleUnauthorizedResponse(res)) return;
        if (!res.ok) {
          if (!cancelled) setIsLoaded(true);
          return;
        }

        const data = await res.json();
        if (cancelled) return;

        const summaries: Conversation[] = Array.isArray(data?.conversations)
          ? data.conversations.map((c: Record<string, unknown>) => ({
              id: String(c.id),
              title: String(c.title || 'New Chat'),
              messages: [],
              createdAt: Number(c.createdAt || Date.now()),
              updatedAt: Number(c.updatedAt || Date.now()),
              selectedProvider: (c.selectedProvider as AiProvider) || undefined,
              selectedModel: typeof c.selectedModel === 'string' ? c.selectedModel : undefined,
              chatMode: c.chatMode === 'agent' || c.chatMode === 'ask' ? c.chatMode : undefined,
              isArchived: Boolean(c.isArchived),
              lastMessageAt: Number(c.lastMessageAt || c.updatedAt || Date.now()),
            }))
          : [];

        setConversations((prev) => {
          // Retain already-loaded messages in memory for matching conversations
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          return summaries.map((s) => {
            const existing = prevMap.get(s.id);
            return existing && existing.messages.length > 0
              ? { ...s, messages: existing.messages }
              : s;
          });
        });

        setConversationsHasMore(Boolean(data?.pagination?.hasMore));
        setConversationsNextCursor(data?.pagination?.nextCursor || null);

        const currentActive = activeConversationIdRef.current;
        if (currentActive && summaries.some((s) => s.id === currentActive)) {
          const cached = conversationsRef.current.find((c) => c.id === currentActive);
          if (!cached || cached.messages.length === 0) {
            await loadConversationDetails(currentActive);
          }
        } else if (!currentActive && summaries.length > 0 && !searchQuery.trim() && !showArchived) {
          setActiveConversationId(summaries[0].id);
          await loadConversationDetails(summaries[0].id);
        }
      } catch {
        // Fallback smoothly
      } finally {
        if (!cancelled) setIsLoaded(true);
      }
    }, searchQuery ? 200 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, showArchived, loadConversationDetails]);

  const loadMoreConversations = useCallback(async () => {
    if (!conversationsHasMore || !conversationsNextCursor || isLoadingMoreConversations) return;
    setIsLoadingMoreConversations(true);
    try {
      const params = new URLSearchParams({
        limit: '25',
        archived: showArchived ? 'true' : 'false',
        cursor: conversationsNextCursor,
      });
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }
      const res = await apiConversations.list({
        limit: 25,
        archived: showArchived,
        search: searchQuery,
        cursor: conversationsNextCursor,
      });
      if (handleUnauthorizedResponse(res) || !res.ok) return;
      const data = await res.json();
      const more: Conversation[] = Array.isArray(data?.conversations)
        ? data.conversations.map((c: Record<string, unknown>) => ({
            id: String(c.id),
            title: String(c.title || 'New Chat'),
            messages: [],
            createdAt: Number(c.createdAt || Date.now()),
            updatedAt: Number(c.updatedAt || Date.now()),
            selectedProvider: (c.selectedProvider as AiProvider) || undefined,
            selectedModel: typeof c.selectedModel === 'string' ? c.selectedModel : undefined,
            chatMode: c.chatMode === 'agent' || c.chatMode === 'ask' ? c.chatMode : undefined,
            isArchived: Boolean(c.isArchived),
          }))
        : [];

      setConversations((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const uniqueMore = more.filter((m) => !seen.has(m.id));
        return [...prev, ...uniqueMore];
      });
      setConversationsHasMore(Boolean(data?.pagination?.hasMore));
      setConversationsNextCursor(data?.pagination?.nextCursor || null);
    } finally {
      setIsLoadingMoreConversations(false);
    }
  }, [conversationsHasMore, conversationsNextCursor, isLoadingMoreConversations, showArchived, searchQuery]);

  const loadOlderMessages = useCallback(async () => {
    const convId = activeConversationId;
    if (!convId || isLoadingOlderMessages) return;
    const pag = messagesPaginationMap[convId];
    if (!pag?.hasMore || !pag.nextCursor) return;

    setIsLoadingOlderMessages(true);
    try {
      const res = await apiConversations.getOlderMessages(convId, pag.nextCursor, 50);
      if (handleUnauthorizedResponse(res) || !res.ok) return;
      const data = await res.json();
      const older = Array.isArray(data?.messages) ? (data.messages as ChatMessageItem[]) : [];

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const existingIds = new Set(c.messages.map((m) => m.id));
          const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
          return {
            ...c,
            messages: [...uniqueOlder, ...c.messages],
          };
        })
      );
      setMessagesPaginationMap((prev) => ({
        ...prev,
        [convId]: {
          hasMore: Boolean(data?.pagination?.hasMore),
          nextCursor: data?.pagination?.nextCursor || null,
        },
      }));
    } finally {
      setIsLoadingOlderMessages(false);
    }
  }, [activeConversationId, isLoadingOlderMessages, messagesPaginationMap]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);
  const messages = activeConversation ? activeConversation.messages : [];
  const activeMessagesPagination = activeConversationId
    ? messagesPaginationMap[activeConversationId]
    : undefined;

  const selectedProvider: AiProvider =
    activeConversation?.selectedProvider ?? defaultProvider;
  const selectedModel: string = activeConversation?.selectedModel ?? defaultModel;
  const chatMode: ChatMode = activeConversation?.chatMode ?? defaultChatMode;

  const persistUserPreferencePatch = useCallback(async (preferences: Record<string, unknown>) => {
    try {
      const data = await apiUsers.updateProfile({ preferences });
      if (data?.user) {
        setUser(data.user);
      }
    } catch {
      // Non-blocking preference save
    }
  }, []);

  const selectModel = useCallback(
    (provider: AiProvider, model: string) => {
      setDefaultProvider(provider);
      setDefaultModel(model);

      void persistUserPreferencePatch({
        preferredProvider: provider,
        preferredModel: model,
      });

      if (activeConversationId) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversationId
              ? { ...c, selectedProvider: provider, selectedModel: model }
              : c
          )
        );
        void apiConversations.update(activeConversationId, { provider, model });
      }
    },
    [activeConversationId, persistUserPreferencePatch]
  );

  const selectChatMode = useCallback(
    (mode: ChatMode) => {
      setDefaultChatMode(mode);

      void persistUserPreferencePatch({ preferredChatMode: mode });

      if (activeConversationId) {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, chatMode: mode } : c))
        );
        void apiConversations.update(activeConversationId, { chatMode: mode });
      }
    },
    [activeConversationId, persistUserPreferencePatch]
  );

  const selectThemePreference = useCallback(
    (theme: ThemePreference) => {
      if (user) {
        void persistUserPreferencePatch({ theme });
      }
    },
    [user, persistUserPreferencePatch]
  );

  const startNewChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isSendingRef.current = false;
    setIsLoading(false);
    setActiveConversationId(null);
  }, []);

  const selectConversation = useCallback(
    (id: string) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      isSendingRef.current = false;
      setIsLoading(false);
      setConversations((prev) =>
        prev.map((c) =>
          c.messages.some((m) => m.isNew)
            ? { ...c, messages: c.messages.map((m) => (m.isNew ? { ...m, isNew: false } : m)) }
            : c
        )
      );
      setActiveConversationId(id);
      void loadConversationDetails(id);
    },
    [loadConversationDetails]
  );

  const renameConversation = useCallback(async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: trimmed } : c))
    );
    const res = await apiConversations.update(id, { title: trimmed });
    if (handleUnauthorizedResponse(res)) return;
  }, []);

  const archiveConversation = useCallback(
    async (id: string, isArchived: boolean) => {
      const res = await apiConversations.update(id, { isArchived });
      if (handleUnauthorizedResponse(res)) return;
      if (!res.ok) return;

      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== id);
        if (activeConversationId === id) {
          const nextId = filtered[0]?.id || null;
          setActiveConversationId(nextId);
          if (nextId) {
            void loadConversationDetails(nextId);
          }
        }
        return filtered;
      });
    },
    [activeConversationId, loadConversationDetails]
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      if (activeConversationId === id && abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      const res = await apiConversations.delete(id);
      if (handleUnauthorizedResponse(res)) return;
      if (!res.ok) return;

      setConversations((prev) => {
        const updated = prev.filter((c) => c.id !== id);
        if (activeConversationId === id) {
          const nextActiveId = updated.length > 0 ? updated[0].id : null;
          setActiveConversationId(nextActiveId);
          if (nextActiveId) {
            void loadConversationDetails(nextActiveId);
          }
        }
        return updated;
      });
    },
    [activeConversationId, loadConversationDetails]
  );

  const clearAllConversations = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);

    const res = await apiConversations.clearAll();
    if (handleUnauthorizedResponse(res)) return;

    setConversations([]);
    setActiveConversationId(null);
  }, []);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isSendingRef.current = false;
    setIsLoading(false);
  }, []);

  const consumeAgentNdjsonStream = useCallback(
    async (
      res: Response,
      targetConvId: string,
      assistantMsgId: string,
      targetProvider: AiProvider,
      targetModel: string,
      signal: AbortSignal
    ) => {
      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const mutateAssistantMsg = (
        updater: (prevMsg: ChatMessageItem) => ChatMessageItem
      ) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== targetConvId) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId ? updater(m) : m
              ),
            };
          })
        );
      };

      const applyEvent = (ev: AgentStreamEvent) => {
        mutateAssistantMsg((msg) => {
          const prevAgent: AgentExecutionState = msg.agentData || {
            runId: '',
            phase: 'planning',
            planSteps: [],
            toolCalls: [],
            pendingApproval: null,
          };

          switch (ev.type) {
            case 'run_started':
              return {
                ...msg,
                provider: ev.provider,
                model: ev.model,
                agentData: {
                  ...prevAgent,
                  runId: ev.runId,
                  phase: 'planning',
                  statusMessage: `Connected to ${ev.workspaceName}`,
                },
              };

            case 'status':
              return {
                ...msg,
                agentData: {
                  ...prevAgent,
                  phase: ev.phase,
                  statusMessage: ev.message,
                },
              };

            case 'plan':
              return {
                ...msg,
                agentData: {
                  ...prevAgent,
                  planSteps: ev.steps,
                },
              };

            case 'tool_call':
              return {
                ...msg,
                agentData: {
                  ...prevAgent,
                  toolCalls: [
                    ...prevAgent.toolCalls,
                    {
                      callId: ev.callId,
                      name: ev.name,
                      args: ev.args,
                      requiresApproval: ev.requiresApproval,
                      status: ev.requiresApproval ? 'awaiting_approval' : 'running',
                      summary: ev.summary,
                    },
                  ],
                },
              };

            case 'approval_required':
              return {
                ...msg,
                agentData: {
                  ...prevAgent,
                  phase: 'waiting_approval',
                  pendingApproval: ev.approval,
                  toolCalls: prevAgent.toolCalls.map((tc) =>
                    tc.callId === ev.approval.callId
                      ? {
                          ...tc,
                          status: 'awaiting_approval',
                          diff: ev.approval.diff,
                          summary: ev.approval.summary,
                        }
                      : tc
                  ),
                },
              };

            case 'tool_result':
              return {
                ...msg,
                agentData: {
                  ...prevAgent,
                  pendingApproval:
                    prevAgent.pendingApproval?.callId === ev.callId
                      ? null
                      : prevAgent.pendingApproval,
                  toolCalls: prevAgent.toolCalls.map((tc) =>
                    tc.callId === ev.callId
                      ? {
                          ...tc,
                          status: ev.status,
                          output: ev.output,
                          diff: ev.diff ?? tc.diff,
                          durationMs: ev.durationMs,
                        }
                      : tc
                  ),
                },
              };

            case 'text_delta':
              return {
                ...msg,
                content: msg.content + ev.delta,
              };

            case 'error':
              return {
                ...msg,
                status: 'error',
                content: cleanDisplayError(ev.message),
                provider: targetProvider,
                model: targetModel,
                agentData: {
                  ...prevAgent,
                  phase: 'error',
                  statusMessage: 'Agent execution failed',
                  pendingApproval: null,
                },
              };

            case 'done': {
              const completed: ChatMessageItem = {
                ...msg,
                status: 'complete',
                content: ev.finalText || msg.content,
                provider: ev.provider,
                model: ev.model,
                agentData: {
                  ...prevAgent,
                  runId: ev.runId,
                  phase: 'complete',
                  statusMessage: 'Completed',
                  planSteps: ev.planSteps,
                  pendingApproval: null,
                },
              };
              if (completed.content.trim() !== '') {
                onResponseCompleteRef.current?.(completed);
              }
              return completed;
            }
          }
        });
      };

      while (true) {
        if (signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const event = JSON.parse(trimmed) as AgentStreamEvent;
            applyEvent(event);
          } catch {
            // Skip incomplete line
          }
        }
      }
    },
    []
  );

  // Send message backed by MongoDB persistence
  const sendMessage = useCallback(
    async (
      text: string,
      overrideTarget?: { provider: AiProvider; model: string; mode?: ChatMode }
    ) => {
      const trimmedText = text.trim();
      if (!trimmedText || isLoading || isSendingRef.current) return;
      isSendingRef.current = true;

      const currentConversations = conversationsRef.current;
      const currentActiveConv = currentConversations.find((c) => c.id === activeConversationId);

      const targetProvider: AiProvider =
        overrideTarget?.provider ?? currentActiveConv?.selectedProvider ?? defaultProvider;
      const targetModel: string =
        overrideTarget?.model ?? currentActiveConv?.selectedModel ?? defaultModel;
      const targetMode: ChatMode =
        overrideTarget?.mode ?? currentActiveConv?.chatMode ?? defaultChatMode;

      const userMessage: ChatMessageItem = {
        id: generateId('msg_user'),
        role: 'user',
        content: trimmedText,
        createdAt: Date.now(),
        status: 'complete',
        mode: targetMode,
        isNew: true,
      };

      let targetId = activeConversationId;
      let historyToSend: ChatApiRequestMessage[] = [];

      // Ensure a persistent MongoDB Conversation exists first
      if (!targetId || !currentConversations.some((c) => c.id === targetId)) {
        const autoTitle = generateConversationTitle(trimmedText);
        try {
          const createRes = await apiConversations.create({
            title: autoTitle,
            provider: targetProvider,
            model: targetModel,
            chatMode: targetMode,
          });
          if (handleUnauthorizedResponse(createRes)) {
            isSendingRef.current = false;
            return;
          }
          if (!createRes.ok) {
            const errJson = await createRes.json().catch(() => ({}));
            throw new Error(errJson?.error || 'Could not create conversation in database.');
          }
          const createdData = await createRes.json();
          const newId = String(createdData.conversation.id);
          const newConversation: Conversation = {
            id: newId,
            title: createdData.conversation.title || autoTitle,
            messages: [userMessage],
            createdAt: createdData.conversation.createdAt || Date.now(),
            updatedAt: createdData.conversation.updatedAt || Date.now(),
            selectedProvider: targetProvider,
            selectedModel: targetModel,
            chatMode: targetMode,
            isArchived: false,
          };

          targetId = newId;
          historyToSend = [{ role: 'user', content: trimmedText }];
          setConversations((prev) => [newConversation, ...prev]);
          setActiveConversationId(newId);
        } catch (createErr) {
          const tempId = generateId('temp_err');
          const errMessage: ChatMessageItem = {
            id: generateId('msg_err'),
            role: 'assistant',
            content: cleanDisplayError(
              createErr instanceof Error ? createErr.message : 'Database connection error.'
            ),
            createdAt: Date.now(),
            status: 'error',
            provider: targetProvider,
            model: targetModel,
            isNew: true,
          };
          setConversations((prev) => [
            {
              id: tempId,
              title: autoTitle,
              messages: [userMessage, errMessage],
              createdAt: Date.now(),
              updatedAt: Date.now(),
              selectedProvider: targetProvider,
              selectedModel: targetModel,
              chatMode: targetMode,
            },
            ...prev,
          ]);
          setActiveConversationId(tempId);
          isSendingRef.current = false;
          return;
        }
      } else {
        const currentMessages = currentActiveConv ? currentActiveConv.messages : [];
        historyToSend = [
          ...currentMessages
            .filter((m) => m.status !== 'error' && m.content.trim() !== '')
            .map((m) => ({ role: m.role, content: m.content })),
          { role: 'user', content: trimmedText },
        ];

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  messages: [...c.messages, userMessage],
                  updatedAt: Date.now(),
                  selectedProvider: targetProvider,
                  selectedModel: targetModel,
                  chatMode: targetMode,
                }
              : c
          )
        );
      }

      setIsLoading(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const appendErrorMessage = (rawMsg: string) => {
        const cleanError = cleanDisplayError(rawMsg);
        const errorMessage: ChatMessageItem = {
          id: generateId('msg_error'),
          role: 'assistant',
          content: cleanError,
          createdAt: Date.now(),
          status: 'error',
          provider: targetProvider,
          model: targetModel,
          mode: targetMode,
          isNew: true,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  messages: [...c.messages, errorMessage],
                  updatedAt: Date.now(),
                }
              : c
          )
        );
      };

      try {
        if (targetMode === 'agent') {
          const assistantMsgId = generateId('msg_agent');
          const initialAgentMsg: ChatMessageItem = {
            id: assistantMsgId,
            role: 'assistant',
            content: '',
            createdAt: Date.now(),
            status: 'sending',
            provider: targetProvider,
            model: targetModel,
            mode: 'agent',
            isNew: true,
            agentData: {
              runId: '',
              phase: 'planning',
              statusMessage: 'Starting agent...',
              planSteps: [],
              toolCalls: [],
              pendingApproval: null,
            },
          };

          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetId
                ? {
                    ...c,
                    messages: [...c.messages, initialAgentMsg],
                    updatedAt: Date.now(),
                  }
                : c
            )
          );

          const res = await apiAi.streamAgent(
            {
              provider: targetProvider,
              model: targetModel,
              messages: historyToSend,
              conversationId: targetId,
            },
            controller.signal
          );

          if (handleUnauthorizedResponse(res)) return;

          if (!res.ok) {
            let errorMsg = `Agent request failed (${res.status})`;
            try {
              const errData = await res.json();
              if (errData?.error) errorMsg = errData.error;
            } catch {
              // ignore
            }
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId
                          ? { ...m, status: 'error' as const, content: cleanDisplayError(errorMsg) }
                          : m
                      ),
                    }
                  : c
              )
            );
            return;
          }

          await consumeAgentNdjsonStream(
            res,
            targetId,
            assistantMsgId,
            targetProvider,
            targetModel,
            controller.signal
          );
          return;
        }

        // Standard Ask Mode (/api/chat)
        const res = await apiAi.streamChat(
          {
            provider: targetProvider,
            model: targetModel,
            messages: historyToSend,
            conversationId: targetId,
          },
          controller.signal
        );

        if (handleUnauthorizedResponse(res)) return;

        if (!res.ok) {
          let errorMsg = `Request failed (${res.status})`;
          try {
            const errorData = await res.json();
            if (errorData && typeof errorData.error === 'string' && errorData.error.trim() !== '') {
              errorMsg = errorData.error;
            }
          } catch {
            // Non-JSON response body
          }
          appendErrorMessage(errorMsg);
          return;
        }

        if (!res.body) {
          appendErrorMessage('Response body stream is unavailable. Please click Retry.');
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulatedText = '';
        const modelMessageId = generateId('msg_assistant');
        let hasCreatedAssistantMessage = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          if (!chunk) continue;

          accumulatedText += chunk;

          if (!hasCreatedAssistantMessage) {
            hasCreatedAssistantMessage = true;
            const initialModelMessage: ChatMessageItem = {
              id: modelMessageId,
              role: 'assistant',
              content: accumulatedText,
              createdAt: Date.now(),
              status: 'complete',
              provider: targetProvider,
              model: targetModel,
              mode: 'ask',
              isNew: true,
            };

            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      messages: [...c.messages, initialModelMessage],
                      updatedAt: Date.now(),
                    }
                  : c
              )
            );
          } else {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === modelMessageId ? { ...m, content: accumulatedText } : m
                      ),
                      updatedAt: Date.now(),
                    }
                  : c
              )
            );
          }
        }

        if (accumulatedText.trim() !== '') {
          onResponseCompleteRef.current?.({
            id: modelMessageId,
            role: 'assistant',
            content: accumulatedText,
            createdAt: Date.now(),
            status: 'complete',
            provider: targetProvider,
            model: targetModel,
            mode: 'ask',
          });
        } else if (!controller.signal.aborted) {
          appendErrorMessage(
            'No response received from the selected model. Please click Retry or switch models.'
          );
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        const rawError =
          err instanceof Error ? err.message : 'Unable to reach AI server. Please click Retry.';
        console.warn('Handled chat request failure:', rawError);
        appendErrorMessage(rawError);
      } finally {
        setIsLoading(false);
        isSendingRef.current = false;
        abortControllerRef.current = null;
      }
    },
    [
      activeConversationId,
      isLoading,
      defaultProvider,
      defaultModel,
      defaultChatMode,
      consumeAgentNdjsonStream,
    ]
  );

  // Resume a paused Agent run
  const approveAgentAction = useCallback(
    async (
      messageId: string,
      runId: string,
      approvalId: string,
      decision: 'approve' | 'reject',
      note?: string
    ) => {
      if (!activeConversationId || isLoading || isSendingRef.current) return;
      isSendingRef.current = true;
      setIsLoading(true);

      const targetConvId = activeConversationId;
      const currentConv = conversationsRef.current.find((c) => c.id === targetConvId);
      const targetMsg = currentConv?.messages.find((m) => m.id === messageId);
      const targetProvider = targetMsg?.provider || selectedProvider;
      const targetModel = targetMsg?.model || selectedModel;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId && m.agentData
                    ? {
                        ...m,
                        agentData: {
                          ...m.agentData,
                          phase: 'executing' as const,
                          statusMessage:
                            decision === 'approve'
                              ? 'Applying approved action...'
                              : 'Action rejected, updating agent...',
                          pendingApproval: null,
                        },
                      }
                    : m
                ),
              }
            : c
        )
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await apiAi.approveAgent(
          { runId, approvalId, decision, note },
          controller.signal
        );

        if (handleUnauthorizedResponse(res)) return;

        if (!res.ok) {
          let errMsg = `Approval error (${res.status})`;
          try {
            const d = await res.json();
            if (d?.error) errMsg = d.error;
          } catch {
            // ignore
          }
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId
                        ? { ...m, status: 'error' as const, content: cleanDisplayError(errMsg) }
                        : m
                    ),
                  }
                : c
            )
          );
          return;
        }

        await consumeAgentNdjsonStream(
          res,
          targetConvId,
          messageId,
          targetProvider,
          targetModel,
          controller.signal
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Approval submission failed.';
        console.warn('Handled agent approval error:', msg);
      } finally {
        setIsLoading(false);
        isSendingRef.current = false;
        abortControllerRef.current = null;
      }
    },
    [activeConversationId, isLoading, selectedProvider, selectedModel, consumeAgentNdjsonStream]
  );

  const retryLastMessage = useCallback(() => {
    if (!activeConversationId || isLoading) return;
    const currentConv = conversationsRef.current.find((c) => c.id === activeConversationId);
    if (!currentConv || currentConv.messages.length === 0) return;

    const msgs = currentConv.messages;
    const lastUserIndex = msgs.map((m) => m.role).lastIndexOf('user');
    if (lastUserIndex === -1) return;

    const userPrompt = msgs[lastUserIndex].content;
    const cleanedMessages = msgs.slice(0, lastUserIndex);

    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === activeConversationId
          ? { ...c, messages: cleanedMessages, updatedAt: Date.now() }
          : c
      );
      conversationsRef.current = updated;
      return updated;
    });

    setTimeout(() => {
      void sendMessage(userPrompt);
    }, 50);
  }, [activeConversationId, isLoading, sendMessage]);

  const regenerateResponse = useCallback(
    (messageId?: string) => {
      if (!activeConversationId || isLoading) return;
      const currentConv = conversationsRef.current.find((c) => c.id === activeConversationId);
      if (!currentConv || currentConv.messages.length === 0) return;

      const msgs = currentConv.messages;
      const targetIndex = messageId
        ? msgs.findIndex((m) => m.id === messageId)
        : msgs.map((m) => m.role).lastIndexOf('assistant');

      if (targetIndex === -1) return;

      let userPrompt = '';
      let userIdx = -1;
      for (let i = targetIndex - 1; i >= 0; i--) {
        if (msgs[i].role === 'user') {
          userPrompt = msgs[i].content;
          userIdx = i;
          break;
        }
      }

      if (!userPrompt || userIdx === -1) return;
      const remainingMessages = msgs.slice(0, userIdx);

      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === activeConversationId
            ? { ...c, messages: remainingMessages, updatedAt: Date.now() }
            : c
        );
        conversationsRef.current = updated;
        return updated;
      });

      setTimeout(() => {
        void sendMessage(userPrompt);
      }, 50);
    },
    [activeConversationId, isLoading, sendMessage]
  );

  const clearCurrentConversation = useCallback(() => {
    if (!activeConversationId) return;
    void deleteConversation(activeConversationId);
  }, [activeConversationId, deleteConversation]);

  const logout = useCallback(async () => {
    try {
      await apiAuth.logout();
    } catch {
      // Ignore logout network issues
    } finally {
      router.push('/login');
      router.refresh();
    }
  }, [router]);

  return {
    user,
    conversations,
    activeConversationId,
    activeConversation,
    messages,
    isLoading,
    isLoaded,
    isLoadingMessages,
    searchQuery,
    setSearchQuery,
    showArchived,
    setShowArchived,
    conversationsHasMore,
    isLoadingMoreConversations,
    loadMoreConversations,
    hasMoreMessages: Boolean(activeMessagesPagination?.hasMore),
    isLoadingOlderMessages,
    loadOlderMessages,
    models,
    isLoadingModels,
    selectedProvider,
    selectedModel,
    chatMode,
    workspaceInfo,
    selectModel,
    selectChatMode,
    selectThemePreference,
    refreshModels,
    sendMessage,
    approveAgentAction,
    stopGeneration,
    retryLastMessage,
    regenerateResponse,
    clearCurrentConversation,
    startNewChat,
    selectConversation,
    renameConversation,
    archiveConversation,
    deleteConversation,
    clearAllConversations,
    logout,
  };
}
