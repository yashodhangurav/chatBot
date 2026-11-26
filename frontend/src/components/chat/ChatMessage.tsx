'use client';

import React, { useState } from 'react';
import { AiProvider, ChatMessageItem } from '@/types/chat';
import {
  Copy,
  Check,
  RotateCw,
  RotateCcw,
  Volume2,
  Pause,
  Play,
  Square,
  AlertCircle,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';
import { AgentTimeline } from './AgentTimeline';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { cn } from '@/lib/utils';

interface ChatMessageProps {
  message: ChatMessageItem;
  onRetry?: () => void;
  onRegenerate?: (messageId: string) => void;
  onApproveAgentAction?: (
    messageId: string,
    runId: string,
    approvalId: string,
    decision: 'approve' | 'reject'
  ) => void;
  isLatestAssistant?: boolean;
  isLoading?: boolean;
  // Text-To-Speech (TTS) Props
  isSpeakingThis?: boolean;
  isPausedThis?: boolean;
  onSpeak?: (text: string, messageId: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  onStop?: () => void;
  onReplay?: (text: string, messageId: string) => void;
}

function formatModelAttribution(provider?: AiProvider, model?: string): string {
  if (provider === 'ollama') {
    return 'Gamma 3.1B · Local';
  }
  if (provider === 'groq') {
    return model ? `Groq · ${model}` : 'Groq';
  }
  if (provider === 'gemini') {
    return model ? `Gemini · ${model}` : 'Gemini';
  }
  return 'Gemini';
}

export function ChatMessage({
  message,
  onRetry,
  onRegenerate,
  onApproveAgentAction,
  isLatestAssistant,
  isLoading,
  isSpeakingThis = false,
  isPausedThis = false,
  onSpeak,
  onPause,
  onResume,
  onStop,
  onReplay,
}: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Failed to copy message:', e);
    }
  };

  // Error Message State
  if (message.status === 'error') {
    const lower = message.content.toLowerCase();
    const errorTitle =
      lower.includes('quota') || lower.includes('rate limit')
        ? 'Rate Limit Reached'
        : lower.includes('ollama') || lower.includes('offline')
        ? 'Local Model Offline'
        : lower.includes('connect') || lower.includes('network')
        ? 'Connection Error'
        : 'Model Request Failed';

    return (
      <div className={cn('py-2.5 px-4 max-w-3xl mx-auto w-full', message.isNew && 'yindra-msg-enter')}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs sm:text-sm leading-relaxed">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-xs">{errorTitle}</span>
                {message.provider && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--danger-border)]">
                    {formatModelAttribution(message.provider, message.model)}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed break-words text-[var(--text-primary)]">
                {message.content}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                You can click Retry or switch to another model using the selector below.
              </p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isLoading}
              className="yindra-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[var(--danger)] text-xs font-medium w-fit flex-shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // User Message (Right-aligned BeeBot-inspired crisp neutral pill)
  if (isUser) {
    return (
      <div className={cn('flex justify-end py-2.5 px-4 max-w-3xl mx-auto w-full', message.isNew && 'yindra-msg-enter')}>
        <div className="bg-[var(--bg-secondary)] text-[var(--text-primary)] rounded-2xl px-4 py-2.5 text-sm leading-relaxed max-w-[85%] sm:max-w-[75%] whitespace-pre-wrap break-words border border-[var(--border-subtle)] shadow-[var(--shadow-xs)] yindra-surface">
          {message.content}
        </div>
      </div>
    );
  }

  // Assistant Message (Structured left-aligned layout with monochrome owl & restrained metadata)
  const attributionText = formatModelAttribution(message.provider, message.model);

  return (
    <div
      className={cn(
        'group relative py-3.5 px-4 max-w-3xl mx-auto w-full text-sm leading-relaxed text-[var(--text-primary)]',
        message.isNew && 'yindra-msg-enter'
      )}
    >
      <div className="flex items-start gap-3 sm:gap-3.5">
        <div className="mt-0.5 flex-shrink-0 hidden sm:flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] yindra-surface">
          <YindraLogo size={16} />
        </div>

        <div className="flex-1 min-w-0">
          {/* Agent Plan, Tool Calls & Approval Card */}
          {message.agentData && (
            <AgentTimeline
              agentData={message.agentData}
              isBusy={isLoading}
              onApprove={
                onApproveAgentAction
                  ? (runId, approvalId, decision) =>
                      onApproveAgentAction(message.id, runId, approvalId, decision)
                  : undefined
              }
            />
          )}

          {/* Markdown Body */}
          {message.content && <MarkdownContent content={message.content} />}

          {/* Model Attribution & Message Actions Footer */}
          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono text-[11px] text-[var(--text-muted)] select-none inline-flex items-center gap-1.5">
              <span>{attributionText}</span>
              {message.mode === 'agent' && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-primary)] dark:text-[var(--accent-lavender)] text-[10px] font-medium">
                  Agent
                </span>
              )}
            </span>

            {/* Actions Bar: subtle hover on desktop, visible on mobile */}
            <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity flex-wrap">
              {onSpeak && (
                <>
                  {isSpeakingThis ? (
                    <>
                      {!isPausedThis ? (
                        <button
                          type="button"
                          onClick={onPause}
                          aria-label="Pause reading"
                          title="Pause reading"
                          className="yindra-press flex items-center gap-1 text-[11px] text-[var(--accent-primary)] dark:text-[var(--accent-lavender)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5 fill-current" />
                          <span>Pause</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onResume}
                          aria-label="Resume reading"
                          title="Resume reading"
                          className="yindra-press flex items-center gap-1 text-[11px] text-[var(--accent-primary)] dark:text-[var(--accent-lavender)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Resume</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={onStop}
                        aria-label="Stop reading"
                        title="Stop reading"
                        className="yindra-press flex items-center gap-1 text-[11px] text-[var(--danger)] px-2 py-1 rounded-md hover:bg-[var(--danger-soft)] cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSpeak(message.content, message.id)}
                      aria-label="Read response aloud"
                      title="Read response aloud"
                      className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Read</span>
                    </button>
                  )}

                  {onReplay && (
                    <button
                      type="button"
                      onClick={() => onReplay(message.content, message.id)}
                      aria-label="Replay speech"
                      title="Replay speech"
                      className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy response to clipboard"
                title="Copy response"
                className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--status-online)]" />
                    <span className="text-[var(--status-online)]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              {onRegenerate && isLatestAssistant && !isLoading && (
                <button
                  type="button"
                  onClick={() => onRegenerate(message.id)}
                  aria-label="Regenerate response"
                  title="Regenerate response"
                  className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
