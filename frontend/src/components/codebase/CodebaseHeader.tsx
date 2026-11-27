'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageSquare, Plus } from 'lucide-react';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassButton } from '@/components/glass';

interface CodebaseHeaderProps {
  selectedProjectId: string | null;
  activeConversationId?: string | null;
  onOpenAddModal: () => void;
}

function CodebaseHeaderComponent({
  selectedProjectId,
  activeConversationId,
  onOpenAddModal,
}: CodebaseHeaderProps) {
  const mainChatHref = (() => {
    if (!selectedProjectId && !activeConversationId) return '/';
    const params = new URLSearchParams();
    if (activeConversationId) params.set('conversationId', activeConversationId);
    if (selectedProjectId) params.set('codebaseProjectId', selectedProjectId);
    return `/?${params.toString()}`;
  })();

  return (
    <header className="glass-surface rounded-[20px] px-3.5 sm:px-4 h-14 flex items-center justify-between gap-3 flex-shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          href="/"
          title="Back to YINDRA Chat"
          aria-label="Back to YINDRA Chat"
          className="yindra-press yindra-focus flex items-center gap-1.5 px-2.5 py-1.5 rounded-[12px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Chat</span>
        </Link>

        <div className="h-4 w-px bg-[var(--glass-divider)]" />

        <div className="size-7 rounded-full glass-surface-subtle flex items-center justify-center flex-shrink-0">
          <YindraLogo size={15} />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
            Codebase Intelligence
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {selectedProjectId && (
          <Link
            href={mainChatHref}
            className="yindra-press yindra-focus hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-xs font-medium border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--glass-hover)]"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Open in Main Chat</span>
          </Link>
        )}
        <GlassButton type="button" variant="primary" size="sm" onClick={onOpenAddModal}>
          <Plus className="w-3.5 h-3.5" />
          <span>Add Project</span>
        </GlassButton>
      </div>
    </header>
  );
}

export const CodebaseHeader = React.memo(CodebaseHeaderComponent);
