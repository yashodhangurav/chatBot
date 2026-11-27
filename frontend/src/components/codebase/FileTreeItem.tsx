'use client';

import React from 'react';
import { ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen } from 'lucide-react';
import { CodebaseFileTreeNode } from '@/types/chat';
import { cn } from '@/lib/utils';

interface FileTreeItemProps {
  node: CodebaseFileTreeNode;
  depth: number;
  expandedDirs: Set<string>;
  selectedFilePath: string | null;
  forceExpandAll?: boolean;
  onToggleDir: (dirPath: string) => void;
  onSelectFile: (filePath: string) => void;
}

function FileTreeItemComponent({
  node,
  depth,
  expandedDirs,
  selectedFilePath,
  forceExpandAll = false,
  onToggleDir,
  onSelectFile,
}: FileTreeItemProps) {
  if (node.type === 'directory') {
    const isExpanded = forceExpandAll || expandedDirs.has(node.path);
    return (
      <div>
        <button
          type="button"
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className="yindra-press w-full flex items-center gap-1.5 py-1.5 pr-2 rounded-[10px] text-xs text-[var(--text-primary)]/90 hover:bg-[var(--glass-hover)] text-left cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0" />
          )}
          {isExpanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>

        {/* Lazy rendering: children mount only when directory is expanded */}
        {isExpanded && node.children && node.children.length > 0 && (
          <div className="space-y-0.5">
            {node.children.map((child) => (
              <FileTreeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                expandedDirs={expandedDirs}
                selectedFilePath={selectedFilePath}
                forceExpandAll={forceExpandAll}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selectedFilePath === node.path;
  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${24 + depth * 12}px` }}
      className={cn(
        'yindra-press w-full flex items-center justify-between gap-2 py-1.5 pr-2 rounded-[10px] text-xs text-left cursor-pointer',
        isSelected
          ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] text-[var(--text-primary)] font-semibold'
          : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]'
      )}
    >
      <span className="flex items-center gap-1.5 min-w-0">
        <FileCode2 className="w-3.5 h-3.5 flex-shrink-0 opacity-80" />
        <span className="truncate">{node.name}</span>
      </span>
      {typeof node.lineCount === 'number' && (
        <span className="font-mono text-[10px] text-[var(--text-muted)] flex-shrink-0">
          {node.lineCount}L
        </span>
      )}
    </button>
  );
}

export const FileTreeItem = React.memo(FileTreeItemComponent);
