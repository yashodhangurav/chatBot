'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AiModelInfo,
  AiProvider,
  ChatMessageItem,
  CodebaseProject,
  Conversation,
  ProjectItem,
} from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { WorkspaceSummaryInfo } from '@/hooks/useChat';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { EmptyState } from './EmptyState';
import { TypingIndicator } from './TypingIndicator';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  FolderInput,
  Link2Off,
  Loader2,
  Lock,
  MoreHorizontal,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Share2,
  Unlock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { VoiceModeOverlay } from './VoiceModeOverlay';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassButton, GlassInput, GlassModal, GlassToast } from '@/components/glass';
import { SpeechLanguage } from '@/hooks/useSpeechRecognition';

interface ChatWindowProps {
  messages: ChatMessageItem[];
  isLoading: boolean;
  activeTitle?: string;
  activeConversation?: Conversation | null;
  projects?: ProjectItem[];
  onTogglePinConversation?: (
    id: string,
    isPinned: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onRenameConversation?: (
    id: string,
    title: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onShareConversation?: (
    id: string,
    regenerate?: boolean
  ) => Promise<{ shareUrl?: string; shareToken?: string; error?: string }>;
  onUnshareConversation?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onLockConversation?: (
    id: string,
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUnlockConversation?: (
    id: string,
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRelockConversation?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveConversationLock?: (
    id: string,
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onMoveConversationToProject?: (
    id: string,
    projectId: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  onCreateProject?: (
    name: string,
    description?: string
  ) => Promise<{ project?: ProjectItem; error?: string }>;
  onArchiveConversation?: (id: string, isArchived: boolean) => Promise<void> | void;
  onSendMessage: (content: string, attachments?: File[]) => void;
  onStopGeneration: () => void;
  onRetry?: () => void;
  onRegenerate?: (messageId: string) => void;
  onClearConversation?: () => void;
  onOpenMobileSidebar: () => void;
  isCollapsedDesktop: boolean;
  onToggleDesktopSidebar: () => void;
  onNewChat: () => void;
  // Multi-Model & Agent Props
  models?: AiModelInfo[];
  selectedProvider?: AiProvider;
  selectedModel?: string;
  onSelectModel?: (provider: AiProvider, model: string) => void;
  onRefreshModels?: () => void;
  isLoadingModels?: boolean;
  chatMode?: ChatMode;
  onSelectChatMode?: (mode: ChatMode) => void;
  codebaseProjects?: CodebaseProject[];
  selectedCodebaseProjectId?: string | null;
  onSelectCodebaseProject?: (projectId: string | null) => void;
  workspaceInfo?: WorkspaceSummaryInfo | null;
  onApproveAgentAction?: (
    messageId: string,
    runId: string,
    approvalId: string,
    decision: 'approve' | 'reject'
  ) => void;
  // Text-To-Speech (TTS) Props
  isSpeaking?: boolean;
  isPaused?: boolean;
  currentMessageId?: string | null;
  onSpeak?: (text: string, messageId: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  onStop?: () => void;
  onReplay?: (text: string, messageId: string) => void;
  autoSpeak?: boolean;
  onToggleAutoSpeak?: () => void;
  onStartVoiceInput?: () => void;
  // Message Pagination Props
  hasMoreMessages?: boolean;
  isLoadingOlderMessages?: boolean;
  onLoadOlderMessages?: () => void;
  // Voice Settings Props
  inputLanguage?: SpeechLanguage;
  onChangeInputLanguage?: (lang: SpeechLanguage) => void;
  voices?: SpeechSynthesisVoice[];
  selectedVoice?: SpeechSynthesisVoice | null;
  isIndianVoice?: boolean;
  rate?: number;
  onSelectVoice?: (voice: SpeechSynthesisVoice) => void;
  onChangeRate?: (rate: number) => void;
  onTestVoice?: (text: string) => void;
}

export function ChatWindow({
  messages,
  isLoading,
  activeTitle,
  activeConversation = null,
  projects = [],
  onTogglePinConversation,
  onRenameConversation,
  onShareConversation,
  onUnshareConversation,
  onLockConversation,
  onUnlockConversation,
  onRelockConversation,
  onRemoveConversationLock,
  onMoveConversationToProject,
  onCreateProject,
  onArchiveConversation,
  onSendMessage,
  onStopGeneration,
  onRetry,
  onRegenerate,
  onOpenMobileSidebar,
  isCollapsedDesktop,
  onToggleDesktopSidebar,
  models = [],
  selectedProvider = 'gemini',
  selectedModel = '',
  onSelectModel,
  onRefreshModels,
  isLoadingModels = false,
  chatMode = 'ask',
  onSelectChatMode,
  codebaseProjects = [],
  selectedCodebaseProjectId = null,
  onSelectCodebaseProject,
  onApproveAgentAction,
  isSpeaking = false,
  isPaused = false,
  currentMessageId = null,
  onSpeak,
  onPause,
  onResume,
  onStop,
  onReplay,
  onStartVoiceInput,
  hasMoreMessages = false,
  isLoadingOlderMessages = false,
  onLoadOlderMessages,
  inputLanguage = 'en-IN',
  onChangeInputLanguage,
}: ChatWindowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  const [userScrolledUp, setUserScrolledUp] = useState<boolean>(false);
  const [isVoiceModeOpen, setIsVoiceModeOpen] = useState<boolean>(false);
  const [menuOpenForId, setMenuOpenForId] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Rename Modal state
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [savingRename, setSavingRename] = useState(false);

  // Share Modal state (shared by standalone Share button + Three-Dot Share item)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Lock / Passcode Modal state + Thread Lock Gate state
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [lockPasscode, setLockPasscode] = useState('');
  const [lockConfirmPasscode, setLockConfirmPasscode] = useState('');
  const [showLockPasscode, setShowLockPasscode] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockBusy, setLockBusy] = useState(false);

  const [gateState, setGateState] = useState<{
    forId: string | null;
    passcode: string;
    showPasscode: boolean;
    error: string | null;
  }>({ forId: null, passcode: '', showPasscode: false, error: null });
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Move to Project Modal state
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [projectError, setProjectError] = useState<string | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);

  const activeId = activeConversation?.id || null;
  const isLockedGate = Boolean(activeConversation?.isLocked && !activeConversation?.isUnlocked);
  const isHeaderMenuOpen = Boolean(activeId && menuOpenForId === activeId);

  const gatePasscode = gateState.forId === activeId ? gateState.passcode : '';
  const showGatePasscode = gateState.forId === activeId ? gateState.showPasscode : false;
  const gateError = gateState.forId === activeId ? gateState.error : null;

  // Close three-dot dropdown on outside click or Escape key
  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setMenuOpenForId(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpenForId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isHeaderMenuOpen]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > 80);
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
    setUserScrolledUp(false);
  };

  useEffect(() => {
    if (!userScrolledUp) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, userScrolledUp]);

  const handleSend = (text: string, files?: File[]) => {
    if (isLockedGate) return;
    setUserScrolledUp(false);
    onSendMessage(text, files);
  };

  // Shared Share handler invoked by BOTH standalone Share button and Three-Dot Share item
  const handleOpenShare = async () => {
    setMenuOpenForId(null);
    if (!activeConversation) {
      setToastNotice({ type: 'err', text: 'Send a message first to share this conversation.' });
      return;
    }

    setCopiedShareLink(false);
    setShareError(null);
    setIsShareModalOpen(true);

    if (activeConversation.isLocked) {
      setSharePath(null);
      setShareError('Locked conversations cannot be shared. Remove the lock first.');
      return;
    }

    if (activeConversation.shareToken) {
      setSharePath(`/share/${activeConversation.shareToken}`);
      return;
    }

    if (!onShareConversation) return;
    setShareBusy(true);
    const result = await onShareConversation(activeConversation.id, false);
    setShareBusy(false);

    if (result.error) {
      setShareError(result.error);
    } else if (result.shareUrl) {
      setSharePath(result.shareUrl);
    } else if (result.shareToken) {
      setSharePath(`/share/${result.shareToken}`);
    }
  };

  const handleRegenerateShare = async () => {
    if (!activeConversation || !onShareConversation) return;
    setShareBusy(true);
    setShareError(null);
    setCopiedShareLink(false);
    const result = await onShareConversation(activeConversation.id, true);
    setShareBusy(false);
    if (result.error) {
      setShareError(result.error);
    } else if (result.shareUrl) {
      setSharePath(result.shareUrl);
      setToastNotice({ type: 'ok', text: 'New share link generated.' });
    }
  };

  const handleRevokeShare = async () => {
    if (!activeConversation || !onUnshareConversation) return;
    setShareBusy(true);
    setShareError(null);
    const result = await onUnshareConversation(activeConversation.id);
    setShareBusy(false);
    if (!result.ok) {
      setShareError(result.error || 'Could not revoke link.');
      return;
    }
    setSharePath(null);
    setIsShareModalOpen(false);
    setToastNotice({ type: 'ok', text: 'Share link revoked.' });
  };

  const handleCopyShareLink = async () => {
    if (!sharePath || typeof window === 'undefined') return;
    const fullUrl = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setShareError('Unable to copy automatically. Copy the URL below.');
    }
  };

  const handleOpenRename = () => {
    setMenuOpenForId(null);
    if (!activeConversation) return;
    setRenameDraft(activeConversation.title || 'New Chat');
    setRenameError(null);
    setIsRenameModalOpen(true);
  };

  const handleSubmitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !onRenameConversation) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError('Title cannot be empty.');
      return;
    }
    setSavingRename(true);
    setRenameError(null);
    const res = await onRenameConversation(activeConversation.id, trimmed);
    setSavingRename(false);
    if (!res.ok) {
      setRenameError(res.error || 'Could not rename conversation.');
      return;
    }
    setIsRenameModalOpen(false);
    setToastNotice({ type: 'ok', text: 'Conversation renamed.' });
  };

  const handleTogglePin = async () => {
    setMenuOpenForId(null);
    if (!activeConversation || !onTogglePinConversation) return;
    const nextPinned = !activeConversation.isPinned;
    const res = await onTogglePinConversation(activeConversation.id, nextPinned);
    if (!res.ok) {
      setToastNotice({ type: 'err', text: res.error || 'Could not update pin state.' });
      return;
    }
    setToastNotice({
      type: 'ok',
      text: nextPinned ? 'Conversation pinned.' : 'Conversation unpinned.',
    });
  };

  const handleOpenLockModal = () => {
    setMenuOpenForId(null);
    if (!activeConversation) return;
    setLockPasscode('');
    setLockConfirmPasscode('');
    setShowLockPasscode(false);
    setLockError(null);
    setIsLockModalOpen(true);
  };

  const handleSetLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !onLockConversation) return;
    if (lockPasscode.trim().length < 4) {
      setLockError('Passcode must be at least 4 characters.');
      return;
    }
    if (lockPasscode !== lockConfirmPasscode) {
      setLockError('Passcodes do not match.');
      return;
    }
    setLockBusy(true);
    setLockError(null);
    const res = await onLockConversation(activeConversation.id, lockPasscode);
    setLockBusy(false);
    if (!res.ok) {
      setLockError(res.error || 'Could not lock conversation.');
      return;
    }
    setIsLockModalOpen(false);
    setToastNotice({ type: 'ok', text: 'Conversation locked.' });
  };

  const handleRelockNow = async () => {
    if (!activeConversation || !onRelockConversation) return;
    setLockBusy(true);
    const res = await onRelockConversation(activeConversation.id);
    setLockBusy(false);
    if (!res.ok) {
      setLockError(res.error || 'Could not lock conversation.');
      return;
    }
    setIsLockModalOpen(false);
    setToastNotice({ type: 'ok', text: 'Conversation locked.' });
  };

  const handleRemoveLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !onRemoveConversationLock) return;
    if (!lockPasscode.trim()) {
      setLockError('Enter the current passcode to remove the lock.');
      return;
    }
    setLockBusy(true);
    setLockError(null);
    const res = await onRemoveConversationLock(activeConversation.id, lockPasscode);
    setLockBusy(false);
    if (!res.ok) {
      setLockError(res.error || 'Incorrect passcode.');
      return;
    }
    setIsLockModalOpen(false);
    setToastNotice({ type: 'ok', text: 'Lock removed.' });
  };

  const handleUnlockGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !onUnlockConversation) return;
    if (!gatePasscode.trim()) {
      setGateState({
        forId: activeId,
        passcode: gatePasscode,
        showPasscode: showGatePasscode,
        error: 'Enter passcode.',
      });
      return;
    }
    setUnlockBusy(true);
    setGateState({
      forId: activeId,
      passcode: gatePasscode,
      showPasscode: showGatePasscode,
      error: null,
    });
    const res = await onUnlockConversation(activeConversation.id, gatePasscode);
    setUnlockBusy(false);
    if (!res.ok) {
      setGateState({
        forId: activeId,
        passcode: gatePasscode,
        showPasscode: showGatePasscode,
        error: res.error || 'Incorrect passcode.',
      });
      return;
    }
    setGateState({ forId: null, passcode: '', showPasscode: false, error: null });
    setToastNotice({ type: 'ok', text: 'Conversation unlocked.' });
  };

  const handleOpenMoveToProject = () => {
    setMenuOpenForId(null);
    if (!activeConversation) return;
    setNewProjectName('');
    setProjectError(null);
    setIsProjectModalOpen(true);
  };

  const handleSelectProject = async (projectId: string | null) => {
    if (!activeConversation || !onMoveConversationToProject) return;
    setProjectBusy(true);
    setProjectError(null);
    const res = await onMoveConversationToProject(activeConversation.id, projectId);
    setProjectBusy(false);
    if (!res.ok) {
      setProjectError(res.error || 'Could not move conversation.');
      return;
    }
    setIsProjectModalOpen(false);
    setToastNotice({
      type: 'ok',
      text: projectId ? 'Moved to project.' : 'Removed from project.',
    });
  };

  const handleCreateAndMoveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !onCreateProject || !onMoveConversationToProject) return;
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      setProjectError('Enter a project name.');
      return;
    }
    setProjectBusy(true);
    setProjectError(null);
    const created = await onCreateProject(trimmed);
    if (created.error || !created.project) {
      setProjectBusy(false);
      setProjectError(created.error || 'Could not create project.');
      return;
    }
    const moved = await onMoveConversationToProject(activeConversation.id, created.project.id);
    setProjectBusy(false);
    if (!moved.ok) {
      setProjectError(moved.error || 'Created project, but could not move chat.');
      return;
    }
    setIsProjectModalOpen(false);
    setToastNotice({ type: 'ok', text: `Moved to ${created.project.name}.` });
  };

  const handleArchive = async () => {
    setMenuOpenForId(null);
    if (!activeConversation || !onArchiveConversation) return;
    const nextArchived = !activeConversation.isArchived;
    await onArchiveConversation(activeConversation.id, nextArchived);
    setToastNotice({
      type: 'ok',
      text: nextArchived ? 'Conversation archived.' : 'Conversation restored.',
    });
  };

  const isEmpty = messages.length === 0;
  const isWaitingForFirstChunk =
    isLoading && messages.length > 0 && messages[messages.length - 1].role === 'user';
  const lastAssistantIndex = messages.map((m) => m.role).lastIndexOf('assistant');
  const fullShareUrl =
    sharePath && typeof window !== 'undefined' ? `${window.location.origin}${sharePath}` : sharePath;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden relative rounded-none md:rounded-[30px]">
      {toastNotice && (
        <div className="fixed bottom-5 right-5 z-50">
          <GlassToast
            tone={toastNotice.type === 'ok' ? 'success' : 'danger'}
            onDismiss={() => setToastNotice(null)}
          >
            {toastNotice.text}
          </GlassToast>
        </div>
      )}

      {/* Rename Modal */}
      <GlassModal
        isOpen={isRenameModalOpen}
        onClose={() => setIsRenameModalOpen(false)}
        maxWidthClass="max-w-sm"
        ariaLabel="Rename conversation"
      >
        <form onSubmit={handleSubmitRename} className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Rename conversation
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Update the title shown in your chat header and sidebar.
            </p>
          </div>
          <GlassInput
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            maxLength={200}
            autoFocus
            required
          />
          {renameError && <p className="text-xs text-[var(--danger)]">{renameError}</p>}
          <div className="flex items-center justify-end gap-2">
            <GlassButton
              type="button"
              variant="glass"
              size="sm"
              onClick={() => setIsRenameModalOpen(false)}
            >
              Cancel
            </GlassButton>
            <GlassButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={savingRename || !renameDraft.trim()}
            >
              {savingRename && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save</span>
            </GlassButton>
          </div>
        </form>
      </GlassModal>

      {/* Share Modal (Shared by Standalone Button & Menu Item) */}
      <GlassModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        maxWidthClass="max-w-md"
        ariaLabel="Share conversation"
      >
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Share conversation
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Anyone with this read-only link can view a snapshot of this conversation.
            </p>
          </div>

          {shareBusy ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Preparing share link...</span>
            </div>
          ) : shareError ? (
            <div className="rounded-[14px] px-3.5 py-2.5 text-xs bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/25">
              {shareError}
            </div>
          ) : fullShareUrl ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <GlassInput
                  type="text"
                  value={fullShareUrl}
                  readOnly
                  onFocus={(e) => e.currentTarget.select()}
                  className="font-mono text-xs"
                />
                <GlassButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleCopyShareLink}
                >
                  {copiedShareLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </GlassButton>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--glass-divider)]">
                <div className="flex items-center gap-2">
                  {sharePath && (
                    <a
                      href={sharePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="yindra-press inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2.5 py-1.5 rounded-[10px] hover:bg-[var(--glass-hover)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleRegenerateShare}
                    className="yindra-press inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2.5 py-1.5 rounded-[10px] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>New link</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRevokeShare}
                  className="yindra-press inline-flex items-center gap-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] px-2.5 py-1.5 rounded-[10px] cursor-pointer"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Revoke link</span>
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end pt-1">
            <GlassButton
              type="button"
              variant="glass"
              size="sm"
              onClick={() => setIsShareModalOpen(false)}
            >
              Done
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* Lock / Manage Passcode Modal */}
      <GlassModal
        isOpen={isLockModalOpen}
        onClose={() => setIsLockModalOpen(false)}
        maxWidthClass="max-w-sm"
        ariaLabel="Conversation lock settings"
      >
        {!activeConversation?.isLocked ? (
          <form onSubmit={handleSetLock} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Lock conversation
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Protect this chat with a passcode. Shared links will be disabled.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLockPasscode((p) => !p)}
                aria-label={showLockPasscode ? 'Hide passcode' : 'Show passcode'}
                className="p-1.5 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                {showLockPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-2.5">
              <GlassInput
                type={showLockPasscode ? 'text' : 'password'}
                value={lockPasscode}
                onChange={(e) => setLockPasscode(e.target.value)}
                placeholder="Passcode (min 4 characters)"
                autoFocus
                required
              />
              <GlassInput
                type={showLockPasscode ? 'text' : 'password'}
                value={lockConfirmPasscode}
                onChange={(e) => setLockConfirmPasscode(e.target.value)}
                placeholder="Confirm passcode"
                required
              />
            </div>

            {lockError && <p className="text-xs text-[var(--danger)]">{lockError}</p>}

            <div className="flex items-center justify-end gap-2">
              <GlassButton
                type="button"
                variant="glass"
                size="sm"
                onClick={() => setIsLockModalOpen(false)}
              >
                Cancel
              </GlassButton>
              <GlassButton type="submit" variant="primary" size="sm" disabled={lockBusy}>
                {lockBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Lock</span>
              </GlassButton>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Conversation lock
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {activeConversation.isUnlocked
                  ? 'This conversation is unlocked for your current session.'
                  : 'Enter your passcode to remove the lock permanently.'}
              </p>
            </div>

            {activeConversation.isUnlocked && (
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--glass-divider)]">
                <span className="text-xs text-[var(--text-secondary)]">
                  Hide messages immediately
                </span>
                <GlassButton
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={handleRelockNow}
                  disabled={lockBusy}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock now</span>
                </GlassButton>
              </div>
            )}

            <form onSubmit={handleRemoveLock} className="space-y-3">
              <label
                htmlFor="remove-lock-passcode"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Enter passcode to remove lock
              </label>
              <GlassInput
                id="remove-lock-passcode"
                type={showLockPasscode ? 'text' : 'password'}
                value={lockPasscode}
                onChange={(e) => setLockPasscode(e.target.value)}
                placeholder="Current passcode"
                required
              />
              {lockError && <p className="text-xs text-[var(--danger)]">{lockError}</p>}
              <div className="flex items-center justify-end gap-2">
                <GlassButton
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setIsLockModalOpen(false)}
                >
                  Cancel
                </GlassButton>
                <GlassButton type="submit" variant="destructive" size="sm" disabled={lockBusy}>
                  {lockBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Remove lock</span>
                </GlassButton>
              </div>
            </form>
          </div>
        )}
      </GlassModal>

      {/* Move to Project Modal */}
      <GlassModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        maxWidthClass="max-w-sm"
        ariaLabel="Move conversation to project"
      >
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Move to Project
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Organize this conversation inside a workspace project.
            </p>
          </div>

          <div className="max-h-52 overflow-y-auto space-y-1.5">
            {activeConversation?.projectId && (
              <button
                type="button"
                disabled={projectBusy}
                onClick={() => handleSelectProject(null)}
                className="yindra-press w-full flex items-center justify-between px-3 py-2 rounded-[12px] border border-[var(--glass-border)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <span>Remove from current project</span>
              </button>
            )}

            {projects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No projects yet. Create one below.
              </p>
            ) : (
              projects.map((proj) => {
                const isSelected = activeConversation?.projectId === proj.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    disabled={projectBusy}
                    onClick={() => handleSelectProject(proj.id)}
                    className={cn(
                      'yindra-press w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-xs cursor-pointer border',
                      isSelected
                        ? 'bg-[var(--glass-active)] border-[var(--glass-border)] text-[var(--text-primary)] font-semibold'
                        : 'border-transparent text-[var(--text-primary)] hover:bg-[var(--glass-hover)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                      <span className="truncate">{proj.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 flex-shrink-0 text-[11px] text-[var(--text-muted)]">
                      {typeof proj.conversationCount === 'number' && (
                        <span>{proj.conversationCount}</span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-[var(--text-primary)]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleCreateAndMoveProject}
            className="pt-3 border-t border-[var(--glass-divider)] space-y-2.5"
          >
            <label
              htmlFor="new-project-name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Create new project
            </label>
            <div className="flex items-center gap-2">
              <GlassInput
                id="new-project-name"
                type="text"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="Project name"
                maxLength={100}
              />
              <GlassButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={projectBusy || !newProjectName.trim()}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create</span>
              </GlassButton>
            </div>
            {projectError && <p className="text-xs text-[var(--danger)]">{projectError}</p>}
          </form>

          <div className="flex justify-end">
            <GlassButton
              type="button"
              variant="glass"
              size="sm"
              onClick={() => setIsProjectModalOpen(false)}
            >
              Cancel
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* Minimal Apple Liquid Glass Conversation Header */}
      <div className="px-3 pt-2.5 md:px-1 md:pt-0 z-10 flex-shrink-0">
        <header className="glass-surface h-14 flex items-center justify-between gap-3 px-3 sm:px-4 rounded-[20px]">
          {/* Header Left: Logo + Conversation Title (+ Mobile/Collapsed Sidebar Trigger) */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="yindra-press yindra-focus md:hidden p-2 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            {isCollapsedDesktop && (
              <button
                type="button"
                onClick={onToggleDesktopSidebar}
                title="Open sidebar"
                aria-label="Open sidebar"
                className="yindra-press yindra-focus hidden md:flex p-2 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-7 rounded-full glass-surface-subtle flex items-center justify-center flex-shrink-0">
                <YindraLogo size={15} />
              </div>
              <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
                {activeConversation?.title || activeTitle || 'YINDRA'}
              </h1>
            </div>
          </div>

          {/* Header Right: ONLY Standalone Share Button + Three-Dot Menu */}
          <div className="flex items-center gap-1.5 flex-shrink-0" ref={headerMenuRef}>
            <button
              type="button"
              onClick={handleOpenShare}
              disabled={!activeConversation}
              title={activeConversation ? 'Share conversation' : 'Start a conversation to share'}
              aria-label="Share conversation"
              className={cn(
                'yindra-press yindra-focus flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-xs font-medium border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer',
                !activeConversation && 'opacity-45 cursor-not-allowed pointer-events-none'
              )}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={!activeConversation}
                onClick={() => setMenuOpenForId((prev) => (prev === activeId ? null : activeId))}
                title="Conversation options"
                aria-label="Conversation options"
                aria-expanded={isHeaderMenuOpen}
                aria-haspopup="menu"
                className={cn(
                  'yindra-press yindra-focus p-2 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer',
                  isHeaderMenuOpen && 'bg-[var(--glass-active)] text-[var(--text-primary)]',
                  !activeConversation && 'opacity-45 cursor-not-allowed pointer-events-none'
                )}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isHeaderMenuOpen && activeConversation && (
                <div
                  role="menu"
                  aria-label="Conversation actions"
                  className="yindra-popover-enter glass-surface-elevated absolute right-0 top-full mt-2 z-40 w-48 rounded-[18px] p-1.5 space-y-0.5"
                >
                  {/* 1. Pin */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleTogglePin}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    {activeConversation.isPinned ? (
                      <>
                        <PinOff className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Unpin</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Pin</span>
                      </>
                    )}
                  </button>

                  {/* 2. Rename */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenRename}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Rename</span>
                  </button>

                  {/* 3. Share */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenShare}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Share</span>
                  </button>

                  {/* 4. Lock */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenLockModal}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    {activeConversation.isLocked && !activeConversation.isUnlocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Unlock</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Lock</span>
                      </>
                    )}
                  </button>

                  {/* 5. Move to Project */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenMoveToProject}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <FolderInput className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Move to Project</span>
                  </button>

                  {/* 6. Archive */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleArchive}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    {activeConversation.isArchived ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Unarchive</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>Archive</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      </div>

      {/* Main Conversation Thread, Lock Gate, or Empty State */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto flex flex-col relative"
      >
        {isLockedGate ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="glass-surface w-full max-w-sm rounded-[24px] p-6 space-y-4 text-center">
              <div className="mx-auto size-11 rounded-full glass-surface-subtle flex items-center justify-center text-[var(--text-primary)]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Conversation locked
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Enter the passcode to view messages and continue this chat.
                </p>
              </div>

              <form onSubmit={handleUnlockGate} className="space-y-3 text-left">
                <div className="relative">
                  <GlassInput
                    type={showGatePasscode ? 'text' : 'password'}
                    value={gatePasscode}
                    onChange={(e) =>
                      setGateState({
                        forId: activeId,
                        passcode: e.target.value,
                        showPasscode: showGatePasscode,
                        error: null,
                      })
                    }
                    placeholder="Enter passcode"
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setGateState({
                        forId: activeId,
                        passcode: gatePasscode,
                        showPasscode: !showGatePasscode,
                        error: gateError,
                      })
                    }
                    aria-label={showGatePasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showGatePasscode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {gateError && <p className="text-xs text-[var(--danger)]">{gateError}</p>}
                <GlassButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={unlockBusy}
                >
                  {unlockBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Unlock conversation</span>
                </GlassButton>
              </form>
            </div>
          </div>
        ) : isEmpty ? (
          <EmptyState onSelectPrompt={handleSend} />
        ) : (
          <div className="py-6 flex-1 space-y-2">
            {activeConversation?.codebaseProjectMissing && (
              <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-2">
                <div className="flex items-start gap-2 rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[var(--text-muted)]" />
                  <span>
                    The linked codebase project was removed. Previous messages remain available, and
                    you can select another indexed project below to continue.
                  </span>
                </div>
              </div>
            )}
            {hasMoreMessages && onLoadOlderMessages && (
              <div className="flex justify-center pb-3">
                <GlassButton
                  variant="glass"
                  size="sm"
                  disabled={isLoadingOlderMessages}
                  onClick={onLoadOlderMessages}
                >
                  {isLoadingOlderMessages ? 'Loading older messages...' : 'Load older messages'}
                </GlassButton>
              </div>
            )}
            {messages.map((message, index) => (
              <ChatMessage
                key={message.id}
                message={message}
                onRetry={onRetry}
                onRegenerate={onRegenerate}
                onApproveAgentAction={onApproveAgentAction}
                isLatestAssistant={index === lastAssistantIndex}
                isLoading={isLoading}
                isSpeakingThis={isSpeaking && currentMessageId === message.id}
                isPausedThis={isPaused && currentMessageId === message.id}
                onSpeak={onSpeak}
                onPause={onPause}
                onResume={onResume}
                onStop={onStop}
                onReplay={onReplay}
              />
            ))}

            {isWaitingForFirstChunk && <TypingIndicator />}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Floating Scroll to Bottom Glass Pill */}
        {!isLockedGate && userScrolledUp && !isEmpty && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Scroll to bottom"
            title="Scroll to bottom"
            className="yindra-popover-enter yindra-press glass-surface-elevated fixed bottom-28 right-6 sm:right-8 z-20 flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--glass-active)] cursor-pointer"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Floating Glass Bottom Prompt Composer (hidden when conversation is locked) */}
      {!isLockedGate && (
        <div className="flex-shrink-0 pt-2">
          <ChatInput
            onSendMessage={handleSend}
            isLoading={isLoading}
            onStopGeneration={onStopGeneration}
            onStartVoiceInput={onStartVoiceInput}
            speechLanguage={inputLanguage}
            onChangeSpeechLanguage={onChangeInputLanguage}
            onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
            models={models}
            selectedProvider={selectedProvider}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            onRefreshModels={onRefreshModels}
            isLoadingModels={isLoadingModels}
            chatMode={chatMode}
            onSelectChatMode={onSelectChatMode}
            codebaseProjects={codebaseProjects}
            selectedCodebaseProjectId={selectedCodebaseProjectId}
            activeConversationId={activeConversation?.id || null}
            onSelectCodebaseProject={onSelectCodebaseProject}
          />
        </div>
      )}

      {/* Dedicated Voice Mode Overlay */}
      <VoiceModeOverlay
        isOpen={isVoiceModeOpen}
        onClose={() => setIsVoiceModeOpen(false)}
        onSendMessage={handleSend}
        isLoading={isLoading}
        onStopGeneration={onStopGeneration}
        isSpeaking={Boolean(isSpeaking)}
        onStopSpeaking={onStop || (() => { })}
        onSpeakText={(text, id) => onSpeak?.(text, id)}
        latestAssistantMessage={lastAssistantIndex >= 0 ? messages[lastAssistantIndex] : null}
        inputLanguage={inputLanguage}
        onChangeInputLanguage={onChangeInputLanguage || (() => { })}
      />
    </div>
  );
}
