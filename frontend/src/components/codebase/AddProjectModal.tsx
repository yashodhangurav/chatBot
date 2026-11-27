'use client';

import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { CodebaseProject } from '@/types/chat';
import { apiCodebase } from '@/lib/api/client';
import { GlassButton, GlassInput, GlassModal, GlassTabs } from '@/components/glass';
import { formatBytes } from './codebaseUtils';

interface AddProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectCreated: (project: CodebaseProject, message: string) => void;
}

export function AddProjectModal({
  isOpen,
  onClose,
  onProjectCreated,
}: AddProjectModalProps) {
  const [addTab, setAddTab] = useState<'zip' | 'github'>('zip');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipProjectName, setZipProjectName] = useState<string>('');
  const [githubUrl, setGithubUrl] = useState<string>('');
  const [githubBranch, setGithubBranch] = useState<string>('');
  const [githubProjectName, setGithubProjectName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const handleUploadZipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!zipFile) {
      setError('Please select a .zip archive of your project.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiCodebase.uploadZip(zipFile, zipProjectName);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Failed to upload ZIP archive.');
        return;
      }
      const created = data.project as CodebaseProject;
      setZipFile(null);
      setZipProjectName('');
      onProjectCreated(
        created,
        `Uploaded "${created.projectName}". Indexing source & embeddings in background...`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGithubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!githubUrl.trim()) {
      setError('Enter a public GitHub repository URL.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiCodebase.connectGithub({
        repositoryUrl: githubUrl.trim(),
        branch: githubBranch.trim() || undefined,
        projectName: githubProjectName.trim() || undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Failed to import GitHub repository.');
        return;
      }
      const created = data.project as CodebaseProject;
      setGithubUrl('');
      setGithubBranch('');
      setGithubProjectName('');
      onProjectCreated(
        created,
        `Imported "${created.projectName}". Indexing repository files...`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub import failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <GlassModal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      maxWidthClass="max-w-md"
      ariaLabel="Add codebase project"
    >
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Import Project Codebase
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Static read-only analysis; uploaded code is never executed.
          </p>
        </div>

        <GlassTabs
          value={addTab}
          onChange={(val) => {
            setError(null);
            setAddTab(val as 'zip' | 'github');
          }}
          items={[
            { value: 'zip', label: 'Upload ZIP' },
            { value: 'github', label: 'GitHub Repo' },
          ]}
        />

        {error && (
          <div className="rounded-[12px] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        {addTab === 'zip' ? (
          <form onSubmit={handleUploadZipSubmit} className="space-y-3.5">
            <div
              onClick={() => zipInputRef.current?.click()}
              className="rounded-[16px] border border-dashed border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] hover:bg-[var(--glass-hover)] p-5 text-center cursor-pointer transition-colors space-y-1.5"
            >
              <Upload className="w-5 h-5 mx-auto text-[var(--text-secondary)]" />
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {zipFile ? zipFile.name : 'Choose a .zip archive'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {zipFile
                  ? formatBytes(zipFile.size)
                  : 'Ignores node_modules, .git, binaries & .env files (max 25 MB)'}
              </p>
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] || null;
                  setZipFile(chosen);
                  if (chosen && !zipProjectName) {
                    setZipProjectName(chosen.name.replace(/\.zip$/i, ''));
                  }
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Project Name (optional)
              </label>
              <GlassInput
                type="text"
                value={zipProjectName}
                onChange={(e) => setZipProjectName(e.target.value)}
                placeholder="My Application"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <GlassButton
                type="button"
                variant="glass"
                size="sm"
                disabled={isSubmitting}
                onClick={onClose}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting || !zipFile}
              >
                {isSubmitting ? 'Uploading...' : 'Upload & Index'}
              </GlassButton>
            </div>
          </form>
        ) : (
          <form onSubmit={handleGithubSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Public GitHub Repository URL
              </label>
              <GlassInput
                type="url"
                required
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Branch (optional)
                </label>
                <GlassInput
                  type="text"
                  value={githubBranch}
                  onChange={(e) => setGithubBranch(e.target.value)}
                  placeholder="main"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Project Name (optional)
                </label>
                <GlassInput
                  type="text"
                  value={githubProjectName}
                  onChange={(e) => setGithubProjectName(e.target.value)}
                  placeholder="Auto-detected"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <GlassButton
                type="button"
                variant="glass"
                size="sm"
                disabled={isSubmitting}
                onClick={onClose}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting || !githubUrl.trim()}
              >
                {isSubmitting ? 'Importing...' : 'Connect & Index'}
              </GlassButton>
            </div>
          </form>
        )}
      </div>
    </GlassModal>
  );
}
