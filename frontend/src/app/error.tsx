'use client';

import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { GlassButton, GlassCard } from '@/components/glass';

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
    <div className="flex h-screen w-full items-center justify-center yindra-canvas p-6 text-[var(--text-primary)]">
      <GlassCard surface="elevated" radius="card" className="yindra-popover-enter w-full max-w-md p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-[var(--danger)]">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <h2 className="text-sm font-semibold">YINDRA encountered an error</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
          {message}
        </p>
        <div className="flex items-center gap-2 pt-1">
          <GlassButton variant="primary" size="sm" onClick={() => retry()}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try again</span>
          </GlassButton>
          <GlassButton variant="glass" size="sm" onClick={() => window.location.reload()}>
            Reload page
          </GlassButton>
        </div>
      </GlassCard>
    </div>
  );
}
