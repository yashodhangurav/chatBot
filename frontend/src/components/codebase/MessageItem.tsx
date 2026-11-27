'use client';

import React, { useState } from 'react';
import { Check, Copy, FileCode2, Loader2 } from 'lucide-react';
import { MarkdownContent } from '@/components/chat/MarkdownContent';
import { cn } from '@/lib/utils';
import { WorkspaceChatMessage } from './codebaseUtils';

interface MessageItemProps {
  message: WorkspaceChatMessage;
  onSelectCitation: (filePath: string, range: { start: number; end: number }) => void;
}

function MessageItemComponent({ message, onSelectCitation }: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const isStreaming = message.status === 'sending';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write unavailable
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col min-w-0',
        message.role === 'user' ? 'items-end' : 'items-start',
        !isStreaming && 'yindra-cv-auto'
      )}
    >
      {message.role === 'user' ? (
        <div className="max-w-[85%] rounded-[20px] px-4 py-2.5 text-sm bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-[var(--shadow-xs)] break-words">
          {message.content}
        </div>
      ) : (
        <div className="w-full min-w-0 space-y-2.5">
          {/* Lightweight non-blur surface inside scroll area for smooth 60fps trackpad scrolling */}
          <div className="yindra-scroll-card rounded-[20px] p-4 min-w-0 overflow-hidden">
            {isStreaming && !message.content ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Searching codebase & generating grounded answer...</span>
              </div>
            ) : message.status === 'error' ? (
              <p className="text-xs text-[var(--danger)]">{message.content}</p>
            ) : (
              <MarkdownContent
                content={message.content}
                isStreaming={isStreaming}
                enableCollapsibleSections={!isStreaming}
              />
            )}
          </div>

          {!isStreaming && message.content && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {(message.citations || []).slice(0, 6).map((c, idx) => (
                  <button
                    key={`${c.filePath}-${c.startLine}-${idx}`}
                    type="button"
                    onClick={() =>
                      onSelectCitation(c.filePath, {
                        start: c.startLine,
                        end: c.endLine,
                      })
                    }
                    className="yindra-press inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--glass-border)] font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer max-w-full"
                  >
                    <FileCode2 className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">
                      {c.filePath}:{c.startLine}-{c.endLine}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="yindra-press inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer flex-shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[var(--status-online)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const MessageItem = React.memo(MessageItemComponent, (prev, next) => {
  return (
    prev.message === next.message && prev.onSelectCitation === next.onSelectCitation
  );
});
