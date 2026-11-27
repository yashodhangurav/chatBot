'use client';

import React from 'react';
import { FileCode2, Loader2 } from 'lucide-react';
import { CodebaseFileDetail } from '@/types/chat';
import { GlassButton } from '@/components/glass';
import { CodeBlock } from '@/components/chat/CodeBlock';
import { formatBytes } from './codebaseUtils';

interface SourceViewerProps {
  selectedFile: CodebaseFileDetail | null;
  highlightRange: { start: number; end: number } | null;
  isLoadingFileContent: boolean;
  onHighlightRange: (range: { start: number; end: number }) => void;
  onAskAboutFile: (filePath: string) => void;
}

function SourceViewerComponent({
  selectedFile,
  highlightRange,
  isLoadingFileContent,
  onHighlightRange,
  onAskAboutFile,
}: SourceViewerProps) {
  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
      {isLoadingFileContent ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading file source...</span>
        </div>
      ) : !selectedFile ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <FileCode2 className="w-6 h-6 text-[var(--text-muted)]" />
          <p className="text-xs text-[var(--text-secondary)]">
            Select any file from the left File Explorer or click a source citation to inspect it
            here.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto yindra-scroll-region p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-mono font-semibold text-[var(--text-primary)] truncate">
                {selectedFile.filePath}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {selectedFile.language} · {selectedFile.lineCount} lines ·{' '}
                {formatBytes(selectedFile.sizeBytes)}
              </p>
            </div>
            <GlassButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onAskAboutFile(selectedFile.filePath)}
            >
              <span>Ask AI about this file</span>
            </GlassButton>
          </div>

          {(selectedFile.symbols.length > 0 || selectedFile.imports.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {selectedFile.symbols.length > 0 && (
                <div className="yindra-scroll-card p-2.5 rounded-[14px]">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Symbols ({selectedFile.symbols.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedFile.symbols.slice(0, 12).map((s, idx) => (
                      <button
                        key={`${s.name}-${idx}`}
                        type="button"
                        onClick={() => onHighlightRange({ start: s.line, end: s.line })}
                        className="px-2 py-0.5 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--glass-border)] font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {s.name}:L{s.line}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {selectedFile.imports.length > 0 && (
                <div className="yindra-scroll-card p-2.5 rounded-[14px]">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Imports ({selectedFile.imports.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedFile.imports.slice(0, 10).map((imp) => (
                      <span
                        key={imp}
                        className="px-2 py-0.5 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--glass-border)] font-mono text-[10px] text-[var(--text-secondary)]"
                      >
                        {imp}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <CodeBlock
            language={selectedFile.language}
            value={selectedFile.content}
            showLineNumbers
            fileName={selectedFile.filePath}
            highlightStartLine={highlightRange?.start ?? null}
            highlightEndLine={highlightRange?.end ?? null}
          />
        </div>
      )}
    </div>
  );
}

export const SourceViewer = React.memo(SourceViewerComponent);
