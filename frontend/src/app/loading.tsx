import React from 'react';
import { YindraLogo } from '@/components/ui/YindraLogo';

export default function Loading() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-primary)] px-4">
      <div className="yindra-app-enter flex flex-col items-center gap-4">
        <YindraLogo variant="full" size={92} />
        <div className="flex items-center gap-1.5 pt-1" aria-label="Loading workspace">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-lavender)] yindra-dot yindra-dot-1" />
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-blue)] yindra-dot yindra-dot-2" />
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] yindra-dot yindra-dot-3" />
        </div>
      </div>
    </div>
  );
}
