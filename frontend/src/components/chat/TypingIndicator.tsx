'use client';

import React from 'react';

export function TypingIndicator() {
  return (
    <div className="yindra-msg-enter py-3 px-4 max-w-3xl mx-auto w-full">
      <div className="flex items-center gap-1.5 py-2" aria-label="YINDRA is thinking">
        <span className="w-2 h-2 rounded-full bg-[var(--accent-lavender)] yindra-dot yindra-dot-1" />
        <span className="w-2 h-2 rounded-full bg-[var(--accent-blue)] yindra-dot yindra-dot-2" />
        <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] yindra-dot yindra-dot-3" />
      </div>
    </div>
  );
}
