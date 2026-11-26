'use client';

import React from 'react';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassCard } from '@/components/glass';

interface EmptyStateProps {
  onSelectPrompt: (prompt: string) => void;
}

const SUGGESTION_PROMPTS = [
  {
    label: 'Explain a programming concept.',
    prompt: 'Explain closures and lexical scope in JavaScript with a concise example.',
  },
  {
    label: 'Debug my code.',
    prompt: 'Help me debug a piece of code. Let me share the snippet and error output.',
  },
  {
    label: 'Help me understand an algorithm.',
    prompt: 'Help me understand how binary search works, including edge cases and complexity.',
  },
  {
    label: 'Design a scalable backend.',
    prompt: 'Design a scalable REST and WebSocket backend architecture for a high-throughput service.',
  },
];

export function EmptyState({ onSelectPrompt }: EmptyStateProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 max-w-2xl mx-auto w-full my-auto">
      <div className="yindra-app-enter flex flex-col items-center text-center mb-8">
        <div className="mb-4 flex items-center justify-center size-16 rounded-full glass-surface shadow-[var(--shadow-glass-card)]">
          <YindraLogo variant="mark" size={34} />
        </div>

        <span className="font-mono text-[11px] font-medium tracking-[0.22em] uppercase text-[var(--text-secondary)] mb-1.5">
          YINDRA
        </span>

        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          What are we building today?
        </h2>
      </div>

      <div className="yindra-app-enter grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
        {SUGGESTION_PROMPTS.map((item) => (
          <GlassCard
            key={item.label}
            surface="subtle"
            radius="card"
            hoverLift
            className="p-0 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              className="yindra-press yindra-focus w-full h-full px-4 py-3.5 text-left hover:bg-[var(--glass-hover)] cursor-pointer rounded-[22px]"
            >
              <span className="block text-[13px] sm:text-sm font-medium text-[var(--text-primary)]">
                {item.label}
              </span>
            </button>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
