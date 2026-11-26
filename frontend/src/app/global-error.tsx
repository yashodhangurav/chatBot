'use client';

import React from 'react';

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'A critical application error occurred.';

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center yindra-canvas p-6 font-sans text-[var(--text-primary)]">
        <div className="glass-surface-elevated w-full max-w-md rounded-[22px] p-6 space-y-4">
          <h2 className="text-sm font-semibold">YINDRA Recovery</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {message}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="yindra-press inline-flex items-center rounded-[14px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] cursor-pointer"
          >
            Recover application
          </button>
        </div>
      </body>
    </html>
  );
}
