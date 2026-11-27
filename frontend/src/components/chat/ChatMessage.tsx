'use client';

import React, { useRef, useState } from 'react';
import NextImage from 'next/image';
import { AiProvider, ChatMessageItem } from '@/types/chat';
import { API_BASE_URL } from '@/lib/api/client';
import { copyFormattedMessageContent } from '@/lib/clipboard';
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
  FileCode2,
  FileText,
  X,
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
    if (model === 'qwen3.5:4b') return 'Qwen 3.5 4B · Local';
    if (model === 'gamma3:1b') return 'Gamma 3.1B · Local';
    return model ? `${model} · Local` : 'Local AI';
  }
  if (provider === 'groq') {
    return model ? `Groq · ${model}` : 'Groq';
  }
  if (provider === 'gemini') {
    return model ? `Gemini · ${model}` : 'Gemini';
  }
  return 'Gemini';
}

function ChatMessageComponent({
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
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const markdownContentRef = useRef<HTMLDivElement>(null);

  const resolveAttachmentUrl = (rawUrl: string): string => {
    if (!rawUrl) return '';
    if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:') || /^https?:\/\//i.test(rawUrl)) {
      return rawUrl;
    }
    const baseWithoutApi = API_BASE_URL.replace(/\/api$/, '');
    if (rawUrl.startsWith('/api/')) {
      return `${baseWithoutApi}${rawUrl}`;
    }
    if (rawUrl.startsWith('/')) {
      return `${API_BASE_URL}${rawUrl}`;
    }
    return `${API_BASE_URL}/${rawUrl}`;
  };

  const formatFileSize = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleCopy = async () => {
    try {
      await copyFormattedMessageContent(markdownContentRef.current, message.content);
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
      <div className={cn('py-2 px-4 max-w-3xl mx-auto w-full', message.isNew && 'yindra-msg-enter')}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 p-4 rounded-[20px] border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs sm:text-sm leading-relaxed">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-xs">{errorTitle}</span>
                {message.provider && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[8px] border border-[var(--danger-border)]">
                    {formatModelAttribution(message.provider, message.model)}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed break-words text-[var(--text-primary)]">
                {message.content}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Click Retry or choose another model below.
              </p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isLoading}
              className="yindra-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] border border-[var(--danger-border)] bg-[var(--glass-surface-elevated)] hover:bg-[var(--glass-hover)] text-[var(--danger)] text-xs font-medium w-fit flex-shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // User Message: Rounded translucent neutral capsule (lightweight, no heavy per-row blur)
  if (isUser) {
    const attachments = message.attachments || [];
    const imageAttachments = attachments.filter((a) => a.kind === 'image');
    const fileAttachments = attachments.filter((a) => a.kind !== 'image');

    return (
      <>
        <div className={cn('flex justify-end py-2 px-4 max-w-3xl mx-auto w-full', message.isNew && 'yindra-msg-enter')}>
          <div className="bg-[var(--msg-user-bg)] text-[var(--text-primary)] rounded-[22px] px-4 py-2.5 text-sm leading-relaxed max-w-[85%] sm:max-w-[75%] border border-[var(--msg-user-border)] shadow-[var(--shadow-glass-pill)] space-y-2.5">
            {imageAttachments.length > 0 && (
              <div
                className={cn(
                  'grid gap-2',
                  imageAttachments.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                )}
              >
                {imageAttachments.map((att) => {
                  const imgUrl = resolveAttachmentUrl(att.url);
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setLightboxImage({ url: imgUrl, name: att.name })}
                      className="group relative overflow-hidden rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] cursor-pointer text-left"
                      title={`View ${att.name}`}
                    >
                      <NextImage
                        src={imgUrl}
                        alt={att.name}
                        width={att.width || 480}
                        height={att.height || 360}
                        unoptimized
                        className="max-h-64 w-auto max-w-full object-contain rounded-[14px] transition-transform duration-200 group-hover:scale-[1.01]"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {fileAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {fileAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] max-w-full"
                  >
                    {att.kind === 'code' ? (
                      <FileCode2 className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                    )}
                    <span className="truncate font-mono text-[11px]">{att.name}</span>
                    {att.size > 0 && (
                      <span className="text-[10px] text-[var(--text-muted)] flex-shrink-0">
                        {formatFileSize(att.size)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {message.content && (
              <div className="whitespace-pre-wrap break-words">{message.content}</div>
            )}
          </div>
        </div>

        {lightboxImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lightboxImage.name}
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="fixed top-4 right-4 p-2 rounded-full bg-[var(--glass-surface-elevated)] text-[var(--text-primary)] border border-[var(--glass-border)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[85vh] overflow-hidden rounded-[20px] border border-[var(--glass-border)] bg-[var(--bg-secondary)]"
            >
              <NextImage
                src={lightboxImage.url}
                alt={lightboxImage.name}
                width={1200}
                height={900}
                unoptimized
                className="max-h-[85vh] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        )}
      </>
    );
  }

  // Assistant Message: Crisp unboxed editorial typography for readability
  const attributionText = formatModelAttribution(message.provider, message.model);

  return (
    <div
      className={cn(
        'group relative py-3.5 px-4 max-w-3xl mx-auto w-full text-sm leading-relaxed text-[var(--text-primary)]',
        message.isNew && 'yindra-msg-enter'
      )}
    >
      <div className="flex items-start gap-3 sm:gap-3.5">
        <div className="mt-0.5 flex-shrink-0 hidden sm:flex items-center justify-center w-7 h-7 rounded-full border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] shadow-[var(--shadow-glass-pill)]">
          <YindraLogo size={15} />
        </div>

        <div className="flex-1 min-w-0">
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

          {message.content && (
            <MarkdownContent
              content={message.content}
              contentRef={markdownContentRef}
              isStreaming={Boolean(isLoading && isLatestAssistant)}
            />
          )}

          {/* Minimal Metadata & Hover Action Controls */}
          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono text-[11px] text-[var(--text-muted)] select-none inline-flex items-center gap-1.5">
              <span>{attributionText}</span>
              {message.mode === 'agent' && (
                <span className="px-1.5 py-0.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] text-[10px] font-medium">
                  Agent
                </span>
              )}
            </span>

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
                          className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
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
                          className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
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
                        className="yindra-press flex items-center gap-1 text-[11px] text-[var(--danger)] px-2 py-1 rounded-[10px] hover:bg-[var(--danger-soft)] cursor-pointer"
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
                      className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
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
                      className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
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
                className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--status-online)]" />
                    <span className="text-[var(--status-online)] font-medium">Copied</span>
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
                  className="yindra-press flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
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

export const ChatMessage = React.memo(ChatMessageComponent);
export { ChatMessage as GlassMessage };
