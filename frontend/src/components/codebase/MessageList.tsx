'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { CodebaseProject } from '@/types/chat';
import { MessageItem } from './MessageItem';
import { STARTER_PROMPTS, WorkspaceChatMessage } from './codebaseUtils';

interface MessageListProps {
  project: CodebaseProject;
  messages: WorkspaceChatMessage[];
  isStreaming: boolean;
  onSelectFile: (filePath: string, range?: { start: number; end: number }) => void;
  onSendStarterPrompt: (prompt: string) => void;
}

const SCROLL_BOTTOM_THRESHOLD = 160;

function MessageListComponent({
  project,
  messages,
  isStreaming,
  onSelectFile,
  onSendStarterPrompt,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef<boolean>(false);
  const prevLenRef = useRef<number>(messages.length);
  const [showJumpToBottom, setShowJumpToBottom] = useState<boolean>(false);

  const handleCitationClick = useCallback(
    (filePath: string, range: { start: number; end: number }) => {
      onSelectFile(filePath, range);
    },
    [onSelectFile]
  );

  // Passive scroll listener: tracks distance from bottom via ref without per-pixel setState
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onScroll = () => {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const isUp = distanceFromBottom > SCROLL_BOTTOM_THRESHOLD;
      if (isUp !== userScrolledUpRef.current) {
        userScrolledUpRef.current = isUp;
        setShowJumpToBottom(isUp);
      }
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // Auto-scroll only when a new message is appended or user has NOT scrolled away to read older messages
  useEffect(() => {
    const newMessageAdded = messages.length > prevLenRef.current;
    prevLenRef.current = messages.length;

    if (newMessageAdded) {
      userScrolledUpRef.current = false;
      const timer = window.setTimeout(() => {
        setShowJumpToBottom(false);
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 20);
      return () => window.clearTimeout(timer);
    }

    if (isStreaming && !userScrolledUpRef.current && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [messages, isStreaming]);

  const scrollToLatest = () => {
    userScrolledUpRef.current = false;
    setShowJumpToBottom(false);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  return (
    <div className="relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden yindra-scroll-region px-4 sm:px-6 py-4 space-y-4"
      >
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto space-y-5 py-4">
            <div className="yindra-scroll-card p-4 rounded-[20px] space-y-2.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Project Analysis Summary
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {project.projectSummary || 'Summary will appear as soon as analysis completes.'}
              </p>
              {project.entryPoints.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)]">Entry points:</span>
                  {project.entryPoints.map((ep) => (
                    <button
                      key={ep}
                      type="button"
                      onClick={() => onSelectFile(ep)}
                      className="px-2 py-0.5 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--glass-border)] font-mono text-[11px] text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                    >
                      {ep}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSendStarterPrompt(item.prompt)}
                  disabled={project.totalFiles === 0 || isStreaming}
                  className="yindra-press yindra-focus yindra-scroll-card hover:bg-[var(--glass-hover)] rounded-[16px] p-3.5 text-left space-y-1 cursor-pointer disabled:opacity-45"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5 min-w-0">
            {messages.map((msg) => (
              <MessageItem
                key={msg.id}
                message={msg}
                onSelectCitation={handleCitationClick}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {showJumpToBottom && messages.length > 0 && (
        <button
          type="button"
          onClick={scrollToLatest}
          aria-label="Scroll to latest message"
          title="Jump to latest"
          className="yindra-press yindra-focus glass-surface-elevated absolute bottom-3 right-5 z-20 flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--glass-active)] cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export const MessageList = React.memo(MessageListComponent);
