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
      <body className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] p-6 font-sans text-[var(--text-primary)]">
        <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 space-y-4">
          <h2 className="text-sm font-semibold">YINDRA Recovery</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {message}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex items-center rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            Recover application
          </button>
        </div>
      </body>
    </html>
  );
}
