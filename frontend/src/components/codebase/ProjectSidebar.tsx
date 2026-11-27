'use client';

import React from 'react';
import { FolderCode, GitBranch, Loader2, RefreshCw } from 'lucide-react';
import { CodebaseFileTreeNode, CodebaseProject } from '@/types/chat';
import { GlassButton } from '@/components/glass';
import { cn } from '@/lib/utils';
import { FileExplorer } from './FileExplorer';
import { isProjectActiveStatus, isProjectCompletedStatus } from './codebaseUtils';

interface ProjectSidebarProps {
  projects: CodebaseProject[];
  selectedProject: CodebaseProject | null;
  selectedProjectId: string | null;
  isLoadingProjects: boolean;
  tree: CodebaseFileTreeNode[];
  isLoadingFiles: boolean;
  expandedDirs: Set<string>;
  selectedFilePath: string | null;
  onSelectProject: (projectId: string) => void;
  onRefreshProjects: () => void;
  onOpenAddModal: () => void;
  onToggleDir: (dirPath: string) => void;
  onSelectFile: (filePath: string) => void;
}

function ProjectSidebarComponent({
  projects,
  selectedProject,
  selectedProjectId,
  isLoadingProjects,
  tree,
  isLoadingFiles,
  expandedDirs,
  selectedFilePath,
  onSelectProject,
  onRefreshProjects,
  onOpenAddModal,
  onToggleDir,
  onSelectFile,
}: ProjectSidebarProps) {
  return (
    <aside className="w-full lg:w-[310px] xl:w-[330px] flex-shrink-0 glass-surface rounded-[24px] p-3 flex flex-col gap-3 min-h-[260px] lg:min-h-0 min-w-0 overflow-hidden">
      <div className="flex items-center justify-between px-1 flex-shrink-0">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Indexed Projects ({projects.length})
        </span>
        <button
          type="button"
          onClick={onRefreshProjects}
          title="Refresh projects"
          aria-label="Refresh projects"
          className="yindra-press p-1 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Real Project List */}
      <div className="space-y-1.5 max-h-[200px] overflow-y-auto yindra-scroll-region pr-0.5 flex-shrink-0">
        {isLoadingProjects ? (
          <div className="space-y-2 py-2">
            <div className="h-12 rounded-[14px] bg-[var(--glass-surface-subtle)] animate-pulse" />
            <div className="h-12 rounded-[14px] bg-[var(--glass-surface-subtle)] animate-pulse opacity-70" />
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[var(--glass-border)] p-4 text-center space-y-2">
            <FolderCode className="w-5 h-5 mx-auto text-[var(--text-muted)]" />
            <p className="text-xs text-[var(--text-secondary)]">
              Upload a project ZIP or connect a public GitHub repository to start.
            </p>
            <GlassButton type="button" variant="glass" size="sm" onClick={onOpenAddModal}>
              Import Codebase
            </GlassButton>
          </div>
        ) : (
          projects.map((proj) => {
            const isActive = proj.id === selectedProjectId;
            const isBusy = isProjectActiveStatus(proj.status);
            const isDone = isProjectCompletedStatus(proj.status);
            return (
              <div
                key={proj.id}
                onClick={() => onSelectProject(proj.id)}
                className={cn(
                  'yindra-press rounded-[16px] px-3 py-2.5 cursor-pointer border transition-colors',
                  isActive
                    ? 'bg-[var(--glass-active)] border-[var(--glass-border)] shadow-[var(--shadow-glass-pill)]'
                    : 'bg-[var(--glass-surface-subtle)]/50 border-transparent hover:bg-[var(--glass-hover)]'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {proj.sourceType === 'github' ? (
                        <GitBranch className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                      ) : (
                        <FolderCode className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                      )}
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {proj.projectName}
                      </p>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 truncate">
                      {proj.indexedFiles}/{proj.totalFiles} files
                      {proj.totalChunks > 0
                        ? ` · ${proj.storedChunks ?? proj.totalChunks}/${proj.totalChunks} chunks`
                        : ''}
                      {proj.languages.length > 0 ? ` · ${proj.languages.slice(0, 2).join(', ')}` : ''}
                    </p>
                  </div>

                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium flex-shrink-0',
                      isDone
                        ? 'bg-[var(--status-online)]/15 text-[var(--status-online)]'
                        : proj.status === 'failed' || proj.status === 'cancelled'
                          ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          : 'bg-[var(--glass-hover)] text-[var(--text-secondary)]'
                    )}
                  >
                    {isBusy && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                    <span className="capitalize">{proj.status}</span>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Collapsible Lazy File Explorer */}
      {selectedProject && (
        <>
          <div className="h-px bg-[var(--glass-divider)] flex-shrink-0" />
          <FileExplorer
            key={selectedProject.id}
            totalFiles={selectedProject.totalFiles}
            tree={tree}
            isLoadingFiles={isLoadingFiles}
            expandedDirs={expandedDirs}
            selectedFilePath={selectedFilePath}
            onToggleDir={onToggleDir}
            onSelectFile={onSelectFile}
          />
        </>
      )}
    </aside>
  );
}

export const ProjectSidebar = React.memo(ProjectSidebarComponent);
