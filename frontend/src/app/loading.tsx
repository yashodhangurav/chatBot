import React from 'react';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassCard, GlassLoader } from '@/components/glass';

export default function Loading() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center yindra-canvas px-4">
      <GlassCard
        surface="main"
        radius="floating"
        className="yindra-app-enter flex flex-col items-center gap-5 px-8 py-7"
      >
        <YindraLogo variant="full" size={88} />
        <GlassLoader label="Loading workspace" />
      </GlassCard>
    </div>
  );
}
