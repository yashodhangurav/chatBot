'use client';

import React, { useRef, useEffect, useState } from 'react';
import { AiModelInfo, AiProvider, ChatMessageItem } from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { WorkspaceSummaryInfo } from '@/hooks/useChat';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { EmptyState } from './EmptyState';
import { TypingIndicator } from './TypingIndicator';
import { ThemeToggle } from './ThemeToggle';
import { PanelLeftOpen, Plus, ArrowDown, Trash2, Volume2, VolumeX, Sliders, AudioLines } from 'lucide-react';
import { cn } from '@/lib/utils';
import { VoiceSettingsPopover } from './VoiceSettingsPopover';
import { VoiceModeOverlay } from './VoiceModeOverlay';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { SpeechLanguage } from '@/hooks/useSpeechRecognition';

interface ChatWindowProps {
  messages: ChatMessageItem[];
  isLoading: boolean;
  activeTitle?: string;
  onSendMessage: (content: string) => void;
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
  onSendMessage,
  onStopGeneration,
  onRetry,
  onRegenerate,
  onClearConversation,
  onOpenMobileSidebar,
  isCollapsedDesktop,
  onToggleDesktopSidebar,
  onNewChat,
  models = [],
  selectedProvider = 'gemini',
  selectedModel = '',
  onSelectModel,
  onRefreshModels,
  isLoadingModels = false,
  chatMode = 'ask',
  onSelectChatMode,
  workspaceInfo,
  onApproveAgentAction,
  isSpeaking,
  isPaused,
  currentMessageId,
  onSpeak,
  onPause,
  onResume,
  onStop,
  onReplay,
  autoSpeak = false,
  onToggleAutoSpeak,
  onStartVoiceInput,
  hasMoreMessages = false,
  isLoadingOlderMessages = false,
  onLoadOlderMessages,
  inputLanguage = 'en-IN',
  onChangeInputLanguage,
  voices = [],
  selectedVoice = null,
  isIndianVoice = false,
  rate = 0.95,
  onSelectVoice,
  onChangeRate,
  onTestVoice,
}: ChatWindowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [userScrolledUp, setUserScrolledUp] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [isVoiceSettingsOpen, setIsVoiceSettingsOpen] = useState<boolean>(false);
  const [isVoiceModeOpen, setIsVoiceModeOpen] = useState<boolean>(false);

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

  const handleSend = (text: string) => {
    setUserScrolledUp(false);
    onSendMessage(text);
  };

  const isEmpty = messages.length === 0;
  const isWaitingForFirstChunk =
    isLoading && messages.length > 0 && messages[messages.length - 1].role === 'user';
  const lastAssistantIndex = messages.map((m) => m.role).lastIndexOf('assistant');

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--bg-primary)] overflow-hidden relative">
      {/* Clear Conversation Confirmation Dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="yindra-fade-enter fixed inset-0 bg-black/45"
            onClick={() => setShowClearConfirm(false)}
          />
          <div className="yindra-popover-enter relative w-full max-w-sm rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-popover)] p-5 z-10">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1.5">
              Clear conversation?
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-4">
              This will remove all messages from the current conversation. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="yindra-press px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearConversation?.();
                  setShowClearConfirm(false);
                }}
                className="yindra-press px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[var(--danger)] hover:bg-[var(--danger-hover)] cursor-pointer"
              >
                Clear messages
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="h-14 flex items-center justify-between px-3 sm:px-4 border-b border-[var(--border-subtle)] z-10 flex-shrink-0 bg-[var(--bg-primary)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            title="Open sidebar"
            aria-label="Open sidebar"
            className="yindra-press yindra-focus md:hidden p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>

          {isCollapsedDesktop && (
            <button
              type="button"
              onClick={onToggleDesktopSidebar}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="yindra-press yindra-focus hidden md:flex p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 px-1.5 min-w-0">
            <YindraLogo size={18} />
            <span className="text-sm font-medium text-[var(--text-primary)] truncate">
              {activeTitle || 'YINDRA'}
            </span>
            {chatMode === 'agent' && workspaceInfo && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] font-mono text-[10px] text-[var(--text-secondary)] flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                {workspaceInfo.workspaceName}
                {workspaceInfo.gitBranch ? ` (${workspaceInfo.gitBranch})` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setIsVoiceModeOpen(true)}
            title="Open Voice Mode"
            aria-label="Open Voice Mode"
            className="yindra-press yindra-focus flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Voice Mode</span>
          </button>

          {!isEmpty && onClearConversation && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="yindra-press yindra-focus flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}

          {onToggleAutoSpeak && (
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              title={
                autoSpeak
                  ? 'Auto-speak is ON. Click to mute'
                  : 'Auto-speak is OFF. Click to enable'
              }
              aria-label={
                autoSpeak
                  ? 'Auto-speak responses is enabled. Click to disable'
                  : 'Auto-speak responses is disabled. Click to enable'
              }
              className={cn(
                'yindra-press yindra-focus flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer',
                autoSpeak
                  ? 'text-[var(--accent-primary)] dark:text-[var(--accent-lavender)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              )}
            >
              {autoSpeak ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {autoSpeak ? 'Voice on' : 'Voice off'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsVoiceSettingsOpen((prev) => !prev)}
            title="Voice settings"
            aria-label="Open voice settings"
            className={cn(
              'yindra-press yindra-focus flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer',
              isVoiceSettingsOpen
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            )}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Voice</span>
          </button>

          <ThemeToggle />

          <button
            type="button"
            onClick={onNewChat}
            title="New chat"
            className={cn(
              'yindra-press yindra-focus items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer',
              isCollapsedDesktop ? 'flex' : 'flex md:hidden'
            )}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New chat</span>
          </button>
        </div>
      </header>

      {/* Voice Settings Minimal Popover Panel */}
      <VoiceSettingsPopover
        isOpen={isVoiceSettingsOpen}
        onClose={() => setIsVoiceSettingsOpen(false)}
        inputLanguage={inputLanguage}
        onChangeInputLanguage={onChangeInputLanguage || (() => {})}
        voices={voices}
        selectedVoice={selectedVoice}
        isIndianVoice={isIndianVoice}
        onSelectVoice={onSelectVoice || (() => {})}
        rate={rate}
        onChangeRate={onChangeRate || (() => {})}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={onToggleAutoSpeak || (() => {})}
        onTestVoice={onTestVoice || (() => {})}
      />

      {/* Main Conversation Thread or Empty State */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto flex flex-col relative bg-[var(--bg-primary)]"
      >
        {isEmpty ? (
          <EmptyState onSelectPrompt={handleSend} />
        ) : (
          <div className="py-6 flex-1 space-y-1.5">
            {hasMoreMessages && onLoadOlderMessages && (
              <div className="flex justify-center pb-3">
                <button
                  type="button"
                  disabled={isLoadingOlderMessages}
                  onClick={onLoadOlderMessages}
                  className="yindra-press px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {isLoadingOlderMessages ? 'Loading older messages...' : 'Load older messages'}
                </button>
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

        {/* Floating Scroll to Bottom Button */}
        {userScrolledUp && !isEmpty && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Scroll to bottom"
            title="Scroll to bottom"
            className="yindra-popover-enter yindra-press fixed bottom-28 right-6 sm:right-8 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-md)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Fixed Bottom Input Area */}
      <div className="flex-shrink-0 bg-[var(--bg-primary)] pt-2">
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
        />
      </div>

      {/* Dedicated Voice Mode Overlay */}
      <VoiceModeOverlay
        isOpen={isVoiceModeOpen}
        onClose={() => setIsVoiceModeOpen(false)}
        onSendMessage={handleSend}
        isLoading={isLoading}
        onStopGeneration={onStopGeneration}
        isSpeaking={Boolean(isSpeaking)}
        onStopSpeaking={onStop || (() => {})}
        onSpeakText={(text, id) => onSpeak?.(text, id)}
        latestAssistantMessage={lastAssistantIndex >= 0 ? messages[lastAssistantIndex] : null}
        inputLanguage={inputLanguage}
        onChangeInputLanguage={onChangeInputLanguage || (() => {})}
      />
    </div>
  );
}
