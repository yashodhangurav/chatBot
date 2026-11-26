'use client';

import React from 'react';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { ThemeToggle } from '@/components/chat/ThemeToggle';

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthCardShell({ title, subtitle, children, footer }: AuthCardShellProps) {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between bg-[var(--bg-primary)] text-[var(--text-primary)] px-4 py-6 transition-colors duration-200">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-end">
        <ThemeToggle variant="segmented" />
      </header>

      <main className="w-full max-w-md mx-auto my-6">
        <div className="yindra-app-enter rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 sm:p-8 shadow-[var(--shadow-sm)] yindra-surface">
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
            <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-sm text-center text-[var(--text-secondary)]">
              {footer}
            </div>
          )}
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-xs text-[var(--text-secondary)]">
        YINDRA Programming Assistant
      </footer>
    </div>
  );
}
