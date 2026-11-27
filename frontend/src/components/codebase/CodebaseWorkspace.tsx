'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Database, Layers, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  AiModelInfo,
  AiProvider,
  ChatApiRequestMessage,
  CodebaseCitation,
  CodebaseFileDetail,
  CodebaseFileTreeNode,
  CodebaseProject,
} from '@/types/chat';
import { SafeUserDTO } from '@/types/user';
import { apiAi, apiCodebase, apiConversations } from '@/lib/api/client';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassButton, GlassTabs, GlassToast } from '@/components/glass';
import { cn } from '@/lib/utils';
import { AddProjectModal } from './AddProjectModal';
import { ChatComposer } from './ChatComposer';
import { CodebaseHeader } from './CodebaseHeader';
import { DeleteProjectModal } from './DeleteProjectModal';
import { IndexingStatusBanner } from './IndexingStatusBanner';
import { MessageList } from './MessageList';
import { ProjectSidebar } from './ProjectSidebar';
import { SourceViewer } from './SourceViewer';
import {
  WorkspaceChatMessage,
  createClientMsgId,
  formatRelativeDate,
  isProjectActiveStatus,
  isProjectCompletedStatus,
  vectorModeLabel,
} from './codebaseUtils';

interface CodebaseWorkspaceProps {
  initialUser: SafeUserDTO;
}

const MAX_CACHED_FILE_DETAILS = 8;

export function CodebaseWorkspace({ initialUser }: CodebaseWorkspaceProps) {
  const [projects, setProjects] = useState<CodebaseProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(true);

  const [tree, setTree] = useState<CodebaseFileTreeNode[]>([]);
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [isLoadingFiles, setIsLoadingFiles] = useState<boolean>(false);

  const [selectedFile, setSelectedFile] = useState<CodebaseFileDetail | null>(null);
  const [highlightRange, setHighlightRange] = useState<{ start: number; end: number } | null>(null);
  const [isLoadingFileContent, setIsLoadingFileContent] = useState<boolean>(false);
  const [activeRightTab, setActiveRightTab] = useState<'chat' | 'source'>('chat');

  const [models, setModels] = useState<AiModelInfo[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<AiProvider>(
    initialUser.preferences?.preferredProvider || 'gemini'
  );
  const [selectedModel, setSelectedModel] = useState<string>(
    initialUser.preferences?.preferredModel || 'gemini-2.5-flash'
  );
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(true);

  const [chatByProject, setChatByProject] = useState<Record<string, WorkspaceChatMessage[]>>({});
  const [conversationIdByProject, setConversationIdByProject] = useState<Record<string, string>>(
    {}
  );
  const [isStreamingChat, setIsStreamingChat] = useState<boolean>(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [projectToDelete, setProjectToDelete] = useState<CodebaseProject | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Refs for cleanup, bounded file cache, and frame-coalesced streaming
  const chatAbortRef = useRef<AbortController | null>(null);
  const fileAbortRef = useRef<AbortController | null>(null);
  const rafFlushRef = useRef<number | null>(null);
  const fileCacheRef = useRef<Map<string, CodebaseFileDetail>>(new Map());
  const chatByProjectRef = useRef(chatByProject);
  const conversationIdByProjectRef = useRef(conversationIdByProject);
  const selectedFileRef = useRef(selectedFile);
  const modelsRef = useRef(models);
  const initialUrlParamsRef = useRef<{ projectId: string | null; conversationId: string | null }>({
    projectId: null,
    conversationId: null,
  });
  const loadedConvProjectsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    chatByProjectRef.current = chatByProject;
  }, [chatByProject]);

  useEffect(() => {
    conversationIdByProjectRef.current = conversationIdByProject;
  }, [conversationIdByProject]);

  useEffect(() => {
    selectedFileRef.current = selectedFile;
  }, [selectedFile]);

  useEffect(() => {
    modelsRef.current = models;
  }, [models]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const activeMessages = useMemo(
    () => (selectedProjectId ? chatByProject[selectedProjectId] || [] : []),
    [chatByProject, selectedProjectId]
  );

  // Global unmount cleanup: abort active requests, clear file cache, cancel rAF
  useEffect(() => {
    const fileCache = fileCacheRef.current;
    return () => {
      chatAbortRef.current?.abort();
      fileAbortRef.current?.abort();
      if (rafFlushRef.current !== null) {
        window.cancelAnimationFrame(rafFlushRef.current);
      }
      fileCache.clear();
    };
  }, []);

  const loadModels = useCallback(async () => {
    setIsLoadingModels(true);
    try {
      const { models: list } = await apiAi.getModelsList();
      if (Array.isArray(list) && list.length > 0) {
        setModels(list);
        const preferredMatches = list.some(
          (m) => m.provider === selectedProvider && m.model === selectedModel
        );
        if (!preferredMatches) {
          const firstReady = list.find((m) => m.status === 'available') || list[0];
          if (firstReady) {
            setSelectedProvider(firstReady.provider);
            setSelectedModel(firstReady.model);
          }
        }
      }
    } catch {
      // Silent fallback
    } finally {
      setIsLoadingModels(false);
    }
  }, [selectedProvider, selectedModel]);

  const loadProjects = useCallback(async (preferredId?: string | null) => {
    try {
      const { projects: list } = await apiCodebase.listProjects();
      setProjects(list || []);
      setSelectedProjectId((prev) => {
        if (preferredId && list.some((p) => p.id === preferredId)) return preferredId;
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load codebase projects.',
      });
    } finally {
      setIsLoadingProjects(false);
    }
  }, []);

  const loadProjectConversation = useCallback(async (projectId: string) => {
    const requestedConvId = initialUrlParamsRef.current.conversationId;
    const requestedProjId = initialUrlParamsRef.current.projectId;
    const hasSpecificUrlConv = Boolean(
      requestedConvId && (!requestedProjId || requestedProjId === projectId)
    );

    if (
      !hasSpecificUrlConv &&
      (loadedConvProjectsRef.current.has(projectId) ||
        (chatByProjectRef.current[projectId] || []).length > 0)
    ) {
      loadedConvProjectsRef.current.add(projectId);
      return;
    }

    loadedConvProjectsRef.current.add(projectId);

    try {
      let targetConvId: string | null = null;
      let convData: {
        conversation?: Record<string, unknown>;
        messages?: Record<string, unknown>[];
      } | null = null;

      if (hasSpecificUrlConv && requestedConvId) {
        initialUrlParamsRef.current.conversationId = null;
        const res = await apiConversations.getById(requestedConvId, 100);
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          const convProjId =
            typeof data?.conversation?.codebaseProjectId === 'string'
              ? data.conversation.codebaseProjectId
              : null;
          if (!data?.conversation?.isLocked && (!convProjId || convProjId === projectId)) {
            targetConvId = requestedConvId;
            convData = data;
          }
        }
      }

      if (!targetConvId) {
        const listRes = await apiConversations.list({
          limit: 10,
          archived: false,
          codebaseProjectId: projectId,
        });
        if (!listRes.ok) return;
        const listData = await listRes.json().catch(() => ({}));
        const firstUnlocked = Array.isArray(listData?.conversations)
          ? listData.conversations.find(
              (c: Record<string, unknown>) => !c?.isLocked && typeof c?.id === 'string'
            )
          : null;
        if (!firstUnlocked?.id) return;

        const detailRes = await apiConversations.getById(String(firstUnlocked.id), 100);
        if (!detailRes.ok) return;
        const detailData = await detailRes.json().catch(() => ({}));
        if (detailData?.conversation?.isLocked) return;
        targetConvId = String(firstUnlocked.id);
        convData = detailData;
      }

      if (!targetConvId || !convData) return;

      const rawMsgs = Array.isArray(convData.messages) ? convData.messages : [];
      const hydrated: WorkspaceChatMessage[] = rawMsgs
        .filter((m) => typeof m?.content === 'string')
        .map((m, idx) => ({
          id:
            typeof m.id === 'string' && m.id
              ? m.id
              : createClientMsgId(`${projectId}_${idx}`),
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || ''),
          provider: typeof m.provider === 'string' ? (m.provider as AiProvider) : undefined,
          model: typeof m.model === 'string' ? m.model : undefined,
          status: 'complete',
        }));

      const finalConvId = targetConvId;
      conversationIdByProjectRef.current = {
        ...conversationIdByProjectRef.current,
        [projectId]: finalConvId,
      };
      setConversationIdByProject((prev) => ({
        ...prev,
        [projectId]: finalConvId,
      }));
      setChatByProject((prev) => {
        if (!hasSpecificUrlConv && (prev[projectId] || []).length > 0) {
          return prev;
        }
        return { ...prev, [projectId]: hydrated };
      });

      const convProvider =
        typeof convData.conversation?.selectedProvider === 'string'
          ? (convData.conversation.selectedProvider as AiProvider)
          : undefined;
      const convModel =
        typeof convData.conversation?.selectedModel === 'string'
          ? convData.conversation.selectedModel
          : undefined;
      if (
        convProvider &&
        convModel &&
        (modelsRef.current.length === 0 ||
          modelsRef.current.some((m) => m.provider === convProvider && m.model === convModel))
      ) {
        setSelectedProvider(convProvider);
        setSelectedModel(convModel);
      }
    } catch {
      loadedConvProjectsRef.current.delete(projectId);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        let urlProjectId: string | null = null;
        let urlConversationId: string | null = null;
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          urlProjectId = params.get('projectId')?.trim() || null;
          urlConversationId = params.get('conversationId')?.trim() || null;
        }

        if (urlConversationId && !urlProjectId) {
          try {
            const res = await apiConversations.getById(urlConversationId, 50);
            if (res.ok) {
              const data = await res.json().catch(() => ({}));
              if (typeof data?.conversation?.codebaseProjectId === 'string') {
                urlProjectId = data.conversation.codebaseProjectId;
              }
            }
          } catch {
            // Non-blocking URL lookup fallback
          }
        }

        initialUrlParamsRef.current = {
          projectId: urlProjectId,
          conversationId: urlConversationId,
        };
        await Promise.allSettled([loadProjects(urlProjectId), loadModels()]);
      })();
    }, 0);
    return () => window.clearTimeout(timer);
    // Initial mount load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFileTree = useCallback(async (projectId: string) => {
    setIsLoadingFiles(true);
    try {
      const data = await apiCodebase.getFiles(projectId);
      setTree(data.tree || []);
      const defaultOpen = new Set<string>();
      for (const node of data.tree || []) {
        if (node.type === 'directory') {
          defaultOpen.add(node.path);
        }
      }
      setExpandedDirs(defaultOpen);
    } catch {
      setTree([]);
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fileAbortRef.current?.abort();
      if (!selectedProjectId) {
        setTree([]);
        setSelectedFile(null);
        return;
      }
      setSelectedFile(null);
      setHighlightRange(null);
      void loadFileTree(selectedProjectId);
      void loadProjectConversation(selectedProjectId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedProjectId, loadFileTree, loadProjectConversation]);

  // Isolated polling loop: runs at 2.5s ONLY while any project has an active indexing job
  const hasActiveIndexing = useMemo(
    () => projects.some((p) => isProjectActiveStatus(p.status)),
    [projects]
  );

  useEffect(() => {
    if (!hasActiveIndexing) return;
    let active = true;
    const prevSelectedStatusRef = {
      status: selectedProject?.status || null,
    };

    const timer = window.setInterval(async () => {
      if (!active) return;
      try {
        const { projects: refreshed } = await apiCodebase.listProjects();
        if (!active) return;
        setProjects(refreshed || []);
        const currentRefreshed = refreshed.find((p) => p.id === selectedProjectId);
        if (
          currentRefreshed &&
          isProjectCompletedStatus(currentRefreshed.status) &&
          !isProjectCompletedStatus(prevSelectedStatusRef.status)
        ) {
          prevSelectedStatusRef.status = currentRefreshed.status;
          void loadFileTree(currentRefreshed.id);
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 2500);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hasActiveIndexing, selectedProjectId, selectedProject?.status, loadFileTree]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSelectProject = useCallback((projectId: string) => {
    setSelectedProjectId((prev) => (prev === projectId ? prev : projectId));
    setActiveRightTab('chat');
  }, []);

  const handleRefreshProjects = useCallback(() => {
    void loadProjects(selectedProjectId);
  }, [loadProjects, selectedProjectId]);

  const handleOpenAddModal = useCallback(() => {
    setIsAddModalOpen(true);
  }, []);

  const handleToggleDir = useCallback((dirPath: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  }, []);

  const handleSelectFile = useCallback(
    async (filePath: string, range?: { start: number; end: number }) => {
      if (!selectedProjectId) return;
      setActiveRightTab('source');
      setHighlightRange(range || null);

      const cacheKey = `${selectedProjectId}:${filePath}`;
      const cached = fileCacheRef.current.get(cacheKey);
      if (cached) {
        // Refresh LRU order cleanly
        fileCacheRef.current.delete(cacheKey);
        fileCacheRef.current.set(cacheKey, cached);
        setSelectedFile(cached);
        setIsLoadingFileContent(false);
        return;
      }

      fileAbortRef.current?.abort();
      const ctrl = new AbortController();
      fileAbortRef.current = ctrl;

      setIsLoadingFileContent(true);
      try {
        const data = await apiCodebase.getFileContent(selectedProjectId, filePath);
        if (ctrl.signal.aborted) return;

        if (fileCacheRef.current.size >= MAX_CACHED_FILE_DETAILS) {
          const oldest = fileCacheRef.current.keys().next().value;
          if (oldest) fileCacheRef.current.delete(oldest);
        }
        fileCacheRef.current.set(cacheKey, data.file);
        setSelectedFile(data.file);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setToast({
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to open file contents.',
        });
      } finally {
        if (!ctrl.signal.aborted) {
          setIsLoadingFileContent(false);
        }
      }
    },
    [selectedProjectId]
  );

  const handleReindex = useCallback(async () => {
    if (!selectedProjectId) return;
    try {
      const res = await apiCodebase.reindex(selectedProjectId);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'err', text: data?.error || 'Unable to trigger re-index.' });
        return;
      }
      if (data.project) {
        setProjects((prev) =>
          prev.map((p) => (p.id === selectedProjectId ? (data.project as CodebaseProject) : p))
        );
      }
      setToast({ type: 'ok', text: 'Incremental re-indexing started cleanly.' });
    } catch {
      setToast({ type: 'err', text: 'Failed to connect for re-indexing.' });
    }
  }, [selectedProjectId]);

  const handleCancelIndexing = useCallback(async () => {
    if (!selectedProjectId) return;
    try {
      const res = await apiCodebase.cancel(selectedProjectId);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'err', text: data?.error || 'Unable to cancel indexing.' });
        return;
      }
      if (data.project) {
        setProjects((prev) =>
          prev.map((p) => (p.id === selectedProjectId ? (data.project as CodebaseProject) : p))
        );
      }
      setToast({
        type: 'ok',
        text: 'Indexing cancellation requested; completed batches are preserved.',
      });
    } catch {
      setToast({ type: 'err', text: 'Failed to request indexing cancellation.' });
    }
  }, [selectedProjectId]);

  const handleSelectModel = useCallback((p: AiProvider, m: string) => {
    setSelectedProvider(p);
    setSelectedModel(m);
  }, []);

  const handleRefreshModels = useCallback(() => {
    void loadModels();
  }, [loadModels]);

  const handleClearSelectedFile = useCallback(() => {
    setSelectedFile(null);
  }, []);

  const handleHighlightRange = useCallback((range: { start: number; end: number }) => {
    setHighlightRange(range);
  }, []);

  const handleStopStream = useCallback(() => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    if (rafFlushRef.current !== null) {
      window.cancelAnimationFrame(rafFlushRef.current);
      rafFlushRef.current = null;
    }
    setIsStreamingChat(false);
  }, []);

  const sendCodebaseQuestion = useCallback(
    async (questionText: string) => {
      if (!selectedProjectId || isStreamingChat) return;
      const text = questionText.trim();
      if (!text) return;

      const projectId = selectedProjectId;
      const userMsgId = createClientMsgId('u');
      const assistantMsgId = createClientMsgId('a');

      const prevMsgs = chatByProjectRef.current[projectId] || [];
      const nextHistoryPayload: ChatApiRequestMessage[] = [
        ...prevMsgs
          .filter((m) => m.status !== 'error' && m.content.trim() !== '')
          .slice(-10)
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
          })),
        { role: 'user', content: text },
      ];

      setActiveRightTab('chat');
      setIsStreamingChat(true);

      setChatByProject((prev) => ({
        ...prev,
        [projectId]: [
          ...(prev[projectId] || []),
          { id: userMsgId, role: 'user', content: text, status: 'complete' },
          {
            id: assistantMsgId,
            role: 'assistant',
            content: '',
            provider: selectedProvider,
            model: selectedModel,
            status: 'sending',
          },
        ],
      }));

      const controller = new AbortController();
      chatAbortRef.current = controller;

      let bufferedText = '';
      let parsedCitations: CodebaseCitation[] = [];
      let searchMode: string | null = null;
      let dirty = false;

      const commitBufferedUi = (finalStatus: 'sending' | 'complete') => {
        const snapshot = bufferedText;
        const citationsSnapshot = parsedCitations;
        const modeSnapshot = searchMode;
        dirty = false;

        setChatByProject((prev) => ({
          ...prev,
          [projectId]: (prev[projectId] || []).map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: snapshot,
                  status: finalStatus,
                  citations: citationsSnapshot,
                  searchMode: modeSnapshot,
                }
              : m
          ),
        }));
      };

      const scheduleFrameFlush = () => {
        if (rafFlushRef.current !== null) return;
        rafFlushRef.current = window.requestAnimationFrame(() => {
          rafFlushRef.current = null;
          if (dirty) {
            commitBufferedUi('sending');
          }
        });
      };

      const existingConvId = conversationIdByProjectRef.current[projectId];
      let returnedConvId: string | null = null;

      try {
        const currentFilePath = selectedFileRef.current?.filePath;

        const res = await apiCodebase.streamChat(
          projectId,
          {
            provider: selectedProvider,
            model: selectedModel,
            messages: nextHistoryPayload,
            ...(existingConvId ? { conversationId: existingConvId } : {}),
            ...(currentFilePath ? { selectedFilePath: currentFilePath } : {}),
            saveMessages: true,
            createConversationIfMissing: true,
          },
          controller.signal
        );

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error || `Request failed (${res.status})`);
        }

        returnedConvId = res.headers.get('X-Conversation-Id');
        if (returnedConvId) {
          conversationIdByProjectRef.current = {
            ...conversationIdByProjectRef.current,
            [projectId]: returnedConvId,
          };
          setConversationIdByProject((prev) => ({ ...prev, [projectId]: returnedConvId as string }));
        }

        searchMode = res.headers.get('X-Codebase-Search-Mode');
        const rawCitationsHeader = res.headers.get('X-Codebase-Citations');
        if (rawCitationsHeader) {
          try {
            parsedCitations = JSON.parse(decodeURIComponent(rawCitationsHeader)) as CodebaseCitation[];
          } catch {
            parsedCitations = [];
          }
        }

        if (!res.body) throw new Error('Streaming response body missing.');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          if (!chunk) continue;
          bufferedText += chunk;
          dirty = true;
          scheduleFrameFlush();
        }

        if (rafFlushRef.current !== null) {
          window.cancelAnimationFrame(rafFlushRef.current);
          rafFlushRef.current = null;
        }

        if (!bufferedText.trim() && !controller.signal.aborted) {
          throw new Error(
            'Empty response received from model. Try another model or verify API keys.'
          );
        }

        commitBufferedUi('complete');
      } catch (err) {
        if (rafFlushRef.current !== null) {
          window.cancelAnimationFrame(rafFlushRef.current);
          rafFlushRef.current = null;
        }
        if (err instanceof Error && err.name === 'AbortError') {
          if (bufferedText.trim()) commitBufferedUi('complete');
          return;
        }
        if (!existingConvId && returnedConvId && bufferedText.trim().length < 20) {
          const nextMap = { ...conversationIdByProjectRef.current };
          delete nextMap[projectId];
          conversationIdByProjectRef.current = nextMap;
          setConversationIdByProject((prev) => {
            const copy = { ...prev };
            delete copy[projectId];
            return copy;
          });
        }
        const errText = err instanceof Error ? err.message : 'Codebase analysis failed.';
        setChatByProject((prev) => ({
          ...prev,
          [projectId]: (prev[projectId] || []).map((m) =>
            m.id === assistantMsgId ? { ...m, content: errText, status: 'error' } : m
          ),
        }));
      } finally {
        setIsStreamingChat(false);
        chatAbortRef.current = null;
      }
    },
    [selectedProjectId, isStreamingChat, selectedProvider, selectedModel]
  );

  const handleNewProjectChat = useCallback(() => {
    if (!selectedProjectId || isStreamingChat) return;
    const pid = selectedProjectId;
    const nextMap = { ...conversationIdByProjectRef.current };
    delete nextMap[pid];
    conversationIdByProjectRef.current = nextMap;
    setConversationIdByProject((prev) => {
      const copy = { ...prev };
      delete copy[pid];
      return copy;
    });
    setChatByProject((prev) => ({ ...prev, [pid]: [] }));
  }, [selectedProjectId, isStreamingChat]);

  const handleAskAboutFile = useCallback(
    (filePath: string) => {
      void sendCodebaseQuestion(
        `Explain ${filePath} in detail, including its exports/symbols and how other files connect to it.`
      );
    },
    [sendCodebaseQuestion]
  );

  const handleSelectFileVoid = useCallback(
    (fp: string, range?: { start: number; end: number }) => {
      void handleSelectFile(fp, range);
    },
    [handleSelectFile]
  );

  const handleSendStarterPrompt = useCallback(
    (prompt: string) => {
      void sendCodebaseQuestion(prompt);
    },
    [sendCodebaseQuestion]
  );

  const handleCancelIndexingVoid = useCallback(() => {
    void handleCancelIndexing();
  }, [handleCancelIndexing]);

  const handleReindexVoid = useCallback(() => {
    void handleReindex();
  }, [handleReindex]);

  const handleCloseAddModal = useCallback(() => {
    setIsAddModalOpen(false);
  }, []);

  const handleCloseDeleteModal = useCallback(() => {
    setProjectToDelete(null);
  }, []);

  const handleDeleteError = useCallback((msg: string) => {
    setToast({ type: 'err', text: msg });
  }, []);

  const handleProjectCreated = useCallback((created: CodebaseProject, message: string) => {
    loadedConvProjectsRef.current.add(created.id);
    setProjects((prev) => [created, ...prev]);
    setSelectedProjectId(created.id);
    setActiveRightTab('chat');
    setIsAddModalOpen(false);
    setToast({ type: 'ok', text: message });
  }, []);

  const handleProjectDeleted = useCallback(
    (deletedId: string) => {
      // Clear cached file details and local chat state belonging to the deleted project
      loadedConvProjectsRef.current.delete(deletedId);
      for (const k of Array.from(fileCacheRef.current.keys())) {
        if (k.startsWith(`${deletedId}:`)) {
          fileCacheRef.current.delete(k);
        }
      }
      const nextConvMap = { ...conversationIdByProjectRef.current };
      delete nextConvMap[deletedId];
      conversationIdByProjectRef.current = nextConvMap;
      setConversationIdByProject((prev) => {
        const copy = { ...prev };
        delete copy[deletedId];
        return copy;
      });
      setChatByProject((prev) => {
        const copy = { ...prev };
        delete copy[deletedId];
        return copy;
      });
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== deletedId);
        if (selectedProjectId === deletedId) {
          setSelectedProjectId(remaining[0]?.id || null);
        }
        return remaining;
      });
      setProjectToDelete(null);
      setToast({ type: 'ok', text: 'Project and indexed chunks deleted cleanly.' });
    },
    [selectedProjectId]
  );

  const activeConversationId = selectedProjectId
    ? conversationIdByProject[selectedProjectId] || null
    : null;

  return (
    <div className="h-[100dvh] w-full yindra-canvas text-[var(--text-primary)] flex flex-col p-2.5 md:p-3 gap-2.5 overflow-hidden">
      {toast && (
        <div className="fixed top-4 right-4 z-50">
          <GlassToast
            tone={toast.type === 'err' ? 'danger' : 'success'}
            onDismiss={() => setToast(null)}
          >
            {toast.text}
          </GlassToast>
        </div>
      )}

      {/* Fixed Application Header */}
      <CodebaseHeader
        selectedProjectId={selectedProjectId}
        activeConversationId={activeConversationId}
        onOpenAddModal={handleOpenAddModal}
      />

      {/* Main Responsive Split Container: Independent Scroll Regions */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col lg:flex-row gap-2.5 overflow-hidden">
        <div className="max-h-[38dvh] lg:max-h-none flex flex-col min-h-0 flex-shrink-0">
          <ProjectSidebar
            projects={projects}
            selectedProject={selectedProject}
            selectedProjectId={selectedProjectId}
            isLoadingProjects={isLoadingProjects}
            tree={tree}
            isLoadingFiles={isLoadingFiles}
            expandedDirs={expandedDirs}
            selectedFilePath={selectedFile?.filePath || null}
            onSelectProject={handleSelectProject}
            onRefreshProjects={handleRefreshProjects}
            onOpenAddModal={handleOpenAddModal}
            onToggleDir={handleToggleDir}
            onSelectFile={handleSelectFileVoid}
          />
        </div>

        {/* Right Main Panel: Independent Project Header + Q&A / Source + Fixed Composer */}
        <main className="flex-1 min-h-0 min-w-0 glass-surface rounded-[24px] flex flex-col overflow-hidden">
          {!selectedProject ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto space-y-4">
              <div className="size-12 rounded-full glass-surface-elevated flex items-center justify-center">
                <YindraLogo size={26} />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold tracking-tight">
                  Analyze Complete Codebases with Grounded Citations
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Import a project ZIP or public GitHub repository. YINDRA extracts source files
                  safely without executing code, builds semantic embeddings with{' '}
                  <code className="font-mono">nomic-embed-text</code>, and answers questions with
                  exact file and line references.
                </p>
              </div>
              <GlassButton
                type="button"
                variant="primary"
                size="md"
                onClick={handleOpenAddModal}
              >
                <Upload className="w-4 h-4" />
                <span>Upload ZIP or Connect GitHub</span>
              </GlassButton>
            </div>
          ) : (
            <>
              {/* Fixed Project Metadata & Action Subheader */}
              <div className="px-4 py-3 border-b border-[var(--glass-divider)] flex flex-wrap items-center justify-between gap-2.5 flex-shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {selectedProject.projectName}
                    </h2>
                    {selectedProject.frameworks.slice(0, 4).map((fw) => (
                      <span
                        key={fw}
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[var(--text-secondary)]"
                      >
                        {fw}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      {selectedProject.indexedFiles}/{selectedProject.totalFiles} files ·{' '}
                      {selectedProject.totalChunks} chunks
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Database className="w-3 h-3" />
                      {vectorModeLabel(selectedProject.vectorSearchMode)}
                    </span>
                    <span>Last indexed: {formatRelativeDate(selectedProject.lastIndexedAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <GlassTabs
                    value={activeRightTab}
                    onChange={(val) => setActiveRightTab(val as 'chat' | 'source')}
                    items={[
                      { value: 'chat', label: 'Project Q&A' },
                      {
                        value: 'source',
                        label: selectedFile ? 'Source Viewer' : 'Source',
                      },
                    ]}
                  />
                  <GlassButton
                    type="button"
                    variant="glass"
                    size="sm"
                    onClick={handleReindexVoid}
                    disabled={isProjectActiveStatus(selectedProject.status)}
                    title="Re-index project incrementally"
                  >
                    <RefreshCw
                      className={cn(
                        'w-3.5 h-3.5',
                        isProjectActiveStatus(selectedProject.status) && 'animate-spin'
                      )}
                    />
                    <span className="hidden sm:inline">Re-index</span>
                  </GlassButton>
                  <button
                    type="button"
                    onClick={() => setProjectToDelete(selectedProject)}
                    title="Delete project"
                    aria-label="Delete project"
                    className="yindra-press yindra-focus p-2 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Isolated Indexing Progress & Recovery Banner */}
              <IndexingStatusBanner
                project={selectedProject}
                onCancel={handleCancelIndexingVoid}
                onReindex={handleReindexVoid}
              />

              {/* Independent Content Views */}
              {activeRightTab === 'source' ? (
                <SourceViewer
                  selectedFile={selectedFile}
                  highlightRange={highlightRange}
                  isLoadingFileContent={isLoadingFileContent}
                  onHighlightRange={handleHighlightRange}
                  onAskAboutFile={handleAskAboutFile}
                />
              ) : (
                <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
                  <MessageList
                    project={selectedProject}
                    messages={activeMessages}
                    isStreaming={isStreamingChat}
                    onSelectFile={handleSelectFileVoid}
                    onSendStarterPrompt={handleSendStarterPrompt}
                  />

                  <ChatComposer
                    projectName={selectedProject.projectName}
                    totalFiles={selectedProject.totalFiles}
                    selectedFilePath={selectedFile?.filePath || null}
                    models={models}
                    selectedProvider={selectedProvider}
                    selectedModel={selectedModel}
                    isLoadingModels={isLoadingModels}
                    isStreaming={isStreamingChat}
                    hasMessages={activeMessages.length > 0}
                    onClearSelectedFile={handleClearSelectedFile}
                    onNewChat={handleNewProjectChat}
                    onSelectModel={handleSelectModel}
                    onRefreshModels={handleRefreshModels}
                    onSubmitQuestion={handleSendStarterPrompt}
                    onStopStream={handleStopStream}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <AddProjectModal
        isOpen={isAddModalOpen}
        onClose={handleCloseAddModal}
        onProjectCreated={handleProjectCreated}
      />

      <DeleteProjectModal
        project={projectToDelete}
        onClose={handleCloseDeleteModal}
        onDeleted={handleProjectDeleted}
        onError={handleDeleteError}
      />
    </div>
  );
}
