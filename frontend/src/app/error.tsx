'use client';

import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'An unexpected interface error occurred.';

  return (
    <div className="flex h-screen w-full items-center justify-center bg-[var(--bg-primary)] p-6 text-[var(--text-primary)]">
      <div className="yindra-popover-enter w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 space-y-4 shadow-[var(--shadow-md)]">
        <div className="flex items-center gap-2.5 text-[var(--danger)]">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <h2 className="text-sm font-semibold">YINDRA encountered an error</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
          {message}
        </p>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => retry()}
            className="yindra-press inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try again</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="yindra-press inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Reload page
          </button>
        </div>
      </div>
    </div>
  );
}
