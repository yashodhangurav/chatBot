'use client';

import React from 'react';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { ThemeToggle } from '@/components/chat/ThemeToggle';
import { GlassCard } from '@/components/glass';

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthCardShell({ title, subtitle, children, footer }: AuthCardShellProps) {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between yindra-canvas text-[var(--text-primary)] px-4 py-6">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-end">
        <ThemeToggle variant="segmented" />
      </header>

      <main className="w-full max-w-md mx-auto my-6">
        <GlassCard surface="main" radius="floating" className="yindra-app-enter p-6 sm:p-8">
          <div className="flex justify-center mb-6">
            <YindraLogo variant="full" size={88} />
          </div>

          <div className="mb-6 text-center">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
              {subtitle}
            </p>
          </div>

          {children}

          {footer && (
            <div className="mt-6 pt-5 border-t border-[var(--glass-divider)] text-sm text-center text-[var(--text-secondary)]">
              {footer}
            </div>
          )}
        </GlassCard>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-xs text-[var(--text-secondary)]">
        YINDRA Programming Assistant
      </footer>
    </div>
  );
}
