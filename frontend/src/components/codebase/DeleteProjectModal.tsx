'use client';

import React, { useState } from 'react';
import { CodebaseProject } from '@/types/chat';
import { apiCodebase } from '@/lib/api/client';
import { GlassButton, GlassModal } from '@/components/glass';

interface DeleteProjectModalProps {
  project: CodebaseProject | null;
  onClose: () => void;
  onDeleted: (deletedId: string) => void;
  onError: (msg: string) => void;
}

export function DeleteProjectModal({
  project,
  onClose,
  onDeleted,
  onError,
}: DeleteProjectModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!project) return;
    setIsDeleting(true);
    try {
      const res = await apiCodebase.deleteProject(project.id);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onError(data?.error || 'Delete failed.');
        return;
      }
      onDeleted(project.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <GlassModal
      isOpen={Boolean(project)}
      onClose={() => !isDeleting && onClose()}
      maxWidthClass="max-w-sm"
      ariaLabel="Confirm delete project"
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Delete codebase project?
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            This permanently removes{' '}
            <span className="font-semibold text-[var(--text-primary)]">
              {project?.projectName}
            </span>
            , all indexed files, and all semantic embeddings.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <GlassButton
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting}
            onClick={onClose}
          >
            Cancel
          </GlassButton>
          <GlassButton
            type="button"
            variant="destructive"
            size="sm"
            disabled={isDeleting}
            onClick={() => void handleConfirm()}
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
}
