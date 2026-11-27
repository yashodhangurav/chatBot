'use client';

import React, { useState } from 'react';
import { ArrowUp, Plus, Square, X } from 'lucide-react';
import { AiModelInfo, AiProvider } from '@/types/chat';
import { ModelSelector } from '@/components/chat/ModelSelector';

interface ChatComposerProps {
  projectName: string;
  totalFiles: number;
  selectedFilePath: string | null;
  models: AiModelInfo[];
  selectedProvider: AiProvider;
  selectedModel: string;
  isLoadingModels: boolean;
  isStreaming: boolean;
  hasMessages?: boolean;
  onClearSelectedFile: () => void;
  onNewChat?: () => void;
  onSelectModel: (provider: AiProvider, model: string) => void;
  onRefreshModels: () => void;
  onSubmitQuestion: (question: string) => void;
  onStopStream: () => void;
}

/**
 * Isolated composer holding its own prompt input state so typing never
 * triggers re-renders in MessageList, FileExplorer, or IndexingStatusBanner.
 */
function ChatComposerComponent({
  projectName,
  totalFiles,
  selectedFilePath,
  models,
  selectedProvider,
  selectedModel,
  isLoadingModels,
  isStreaming,
  hasMessages = false,
  onClearSelectedFile,
  onNewChat,
  onSelectModel,
  onRefreshModels,
  onSubmitQuestion,
  onStopStream,
}: ChatComposerProps) {
  const [promptInput, setPromptInput] = useState<string>('');

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || totalFiles === 0 || isStreaming) return;
    setPromptInput('');
    onSubmitQuestion(trimmed);
  };

  return (
    <div className="px-4 sm:px-6 pb-4 pt-2 border-t border-[var(--glass-divider)] flex-shrink-0">
      <form
        onSubmit={handleSubmit}
        className="max-w-3xl mx-auto rounded-[22px] glass-surface-elevated border border-[var(--glass-border)] p-2.5 space-y-2"
      >
        {selectedFilePath && (
          <div className="flex items-center justify-between px-2 py-1 rounded-[10px] bg-[var(--bg-secondary)] text-[11px] text-[var(--text-secondary)]">
            <span className="truncate font-mono">Context focus: {selectedFilePath}</span>
            <button
              type="button"
              onClick={onClearSelectedFile}
              className="p-0.5 hover:text-[var(--text-primary)] cursor-pointer flex-shrink-0"
              aria-label="Clear file focus"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <textarea
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          rows={2}
          placeholder={`Ask YINDRA about ${projectName}...`}
          className="w-full resize-none bg-transparent px-2 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none prompt-scrollbar"
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <ModelSelector
              models={models}
              selectedProvider={selectedProvider}
              selectedModel={selectedModel}
              onSelectModel={onSelectModel}
              onRefreshModels={onRefreshModels}
              isLoadingModels={isLoadingModels}
              disabled={isStreaming}
              direction="up"
            />
            {hasMessages && onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                disabled={isStreaming}
                title="Start a new conversation for this project"
                className="yindra-press yindra-focus inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[12px] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer flex-shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New chat</span>
              </button>
            )}
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStopStream}
              aria-label="Stop response"
              className="yindra-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--accent-contrast)] cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!promptInput.trim() || totalFiles === 0}
              aria-label="Ask codebase question"
              className="yindra-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export const ChatComposer = React.memo(ChatComposerComponent);
