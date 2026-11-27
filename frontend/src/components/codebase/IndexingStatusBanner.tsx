'use client';

import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { CodebaseProject } from '@/types/chat';
import { cn } from '@/lib/utils';
import { isProjectActiveStatus, isProjectCompletedStatus } from './codebaseUtils';

interface IndexingStatusBannerProps {
  project: CodebaseProject;
  onCancel: () => void;
  onReindex: () => void;
}

function IndexingStatusBannerComponent({
  project,
  onCancel,
  onReindex,
}: IndexingStatusBannerProps) {
  const isCompleted = isProjectCompletedStatus(project.status);
  if (isCompleted && !project.indexingError) {
    return null;
  }

  const isActive = isProjectActiveStatus(project.status);
  const isErrorOrCancelled = project.status === 'failed' || project.status === 'cancelled';

  const progressRatio =
    project.totalChunks > 0
      ? Math.min(1, Math.max(0, (project.generatedEmbeddings ?? 0) / project.totalChunks))
      : Math.min(
          1,
          Math.max(0, (project.processedFiles ?? 0) / Math.max(1, project.totalFiles))
        );

  return (
    <div
      className={cn(
        'px-4 py-2.5 text-xs border-b border-[var(--glass-divider)] flex-shrink-0 space-y-1.5',
        isErrorOrCancelled
          ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
          : 'bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
      )}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {isErrorOrCancelled ? (
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
          )}
          <span className="truncate font-medium">
            {project.indexingError || project.statusMessage}
          </span>
        </div>

        {isActive ? (
          <button
            type="button"
            onClick={onCancel}
            className="yindra-press px-2.5 py-1 rounded-[8px] border border-[var(--glass-border)] text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer flex-shrink-0"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={onReindex}
            className="yindra-press px-2.5 py-1 rounded-[8px] border border-[var(--glass-border)] text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer flex-shrink-0"
          >
            Retry Indexing
          </button>
        )}
      </div>

      {isActive && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span>
              Stage:{' '}
              <strong className="capitalize">{project.currentStage || project.status}</strong>
            </span>
            <span>
              Files scanned: {project.processedFiles ?? project.indexedFiles}/{project.totalFiles}
            </span>
            {project.totalChunks > 0 && (
              <span>
                Embeddings: {project.generatedEmbeddings ?? 0}/{project.totalChunks} · Stored
                chunks: {project.storedChunks ?? 0}
              </span>
            )}
          </div>
          {(project.totalChunks > 0 || project.totalFiles > 0) && (
            <div className="h-1 w-full rounded-full bg-[var(--glass-hover)] overflow-hidden">
              <div
                className="h-full w-full origin-left bg-[var(--text-primary)] transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const IndexingStatusBanner = React.memo(IndexingStatusBannerComponent);
