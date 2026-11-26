'use client';

import React from 'react';

export function TypingIndicator() {
  return (
    <div className="yindra-msg-enter py-3 px-4 max-w-3xl mx-auto w-full">
      <div
        className="glass-surface-subtle inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full"
        aria-label="YINDRA is thinking"
      >
        <span className="w-2 h-2 rounded-full bg-[var(--text-primary)] yindra-dot yindra-dot-1" />
        <span className="w-2 h-2 rounded-full bg-[var(--text-secondary)] yindra-dot yindra-dot-2" />
        <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] yindra-dot yindra-dot-3" />
      </div>
    </div>
  );
}
