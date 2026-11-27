'use client';

import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CodebaseFileTreeNode } from '@/types/chat';
import { GlassSearch } from '@/components/glass';
import { FileTreeItem } from './FileTreeItem';
import { filterFileTreeNodes } from './codebaseUtils';

interface FileExplorerProps {
  totalFiles: number;
  tree: CodebaseFileTreeNode[];
  isLoadingFiles: boolean;
  expandedDirs: Set<string>;
  selectedFilePath: string | null;
  onToggleDir: (dirPath: string) => void;
  onSelectFile: (filePath: string) => void;
}

const MAX_TOP_LEVEL_RENDER = 180;

function FileExplorerComponent({
  totalFiles,
  tree,
  isLoadingFiles,
  expandedDirs,
  selectedFilePath,
  onToggleDir,
  onSelectFile,
}: FileExplorerProps) {
  const [searchInput, setSearchInput] = useState<string>('');
  const [showAllNodes, setShowAllNodes] = useState<boolean>(false);
  const deferredQuery = useDeferredValue(searchInput.trim().toLowerCase());

  const handleSearchChange = useCallback((next: string) => {
    setSearchInput(next);
    setShowAllNodes(false);
  }, []);

  const filteredTree = useMemo(
    () => filterFileTreeNodes(tree, deferredQuery),
    [tree, deferredQuery]
  );

  const visibleNodes = useMemo(() => {
    if (showAllNodes || filteredTree.length <= MAX_TOP_LEVEL_RENDER) {
      return filteredTree;
    }
    return filteredTree.slice(0, MAX_TOP_LEVEL_RENDER);
  }, [filteredTree, showAllNodes]);

  return (
    <>
      <div className="flex items-center justify-between px-1 flex-shrink-0">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          File Explorer
        </span>
        <span className="text-[11px] font-mono text-[var(--text-muted)]">{totalFiles} files</span>
      </div>

      <div className="flex-shrink-0">
        <GlassSearch
          value={searchInput}
          onChange={handleSearchChange}
          placeholder="Filter files by path..."
          ariaLabel="Filter project files"
        />
      </div>

      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto yindra-scroll-region pr-0.5 space-y-0.5">
        {isLoadingFiles ? (
          <div className="py-6 flex items-center justify-center text-xs text-[var(--text-muted)] gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading files...</span>
          </div>
        ) : visibleNodes.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] px-2 py-4">
            {deferredQuery ? 'No files match that filter.' : 'No source files indexed yet.'}
          </p>
        ) : (
          <>
            {visibleNodes.map((node) => (
              <FileTreeItem
                key={node.path}
                node={node}
                depth={0}
                expandedDirs={expandedDirs}
                selectedFilePath={selectedFilePath}
                forceExpandAll={deferredQuery.length > 0}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
            {filteredTree.length > visibleNodes.length && (
              <button
                type="button"
                onClick={() => setShowAllNodes(true)}
                className="w-full py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-[10px] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                Show {filteredTree.length - visibleNodes.length} more items
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

export const FileExplorer = React.memo(FileExplorerComponent);
