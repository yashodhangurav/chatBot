'use client';

import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/components/providers/ThemeProvider';
import { ThemePreference } from '@/types/user';

interface ThemeToggleProps {
  className?: string;
  variant?: 'cycle' | 'segmented';
  onThemeChange?: (nextTheme: ThemePreference) => void;
}

const ORDER: ThemePreference[] = ['light', 'dark', 'system'];

export function ThemeToggle({
  className,
  variant = 'cycle',
  onThemeChange,
}: ThemeToggleProps) {
  const { theme, mounted, setTheme } = useTheme();

  const handleSelect = (next: ThemePreference) => {
    setTheme(next);
    onThemeChange?.(next);
  };

  if (variant === 'segmented') {
    const activeTheme: ThemePreference = mounted ? theme : 'system';
    const items: { value: ThemePreference; label: string; icon: React.ReactNode }[] = [
      { value: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
      { value: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
      { value: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
    ];

    return (
      <div
        role="group"
        aria-label="Theme preference"
        className={cn(
          'inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-0.5',
          className
        )}
      >
        {items.map((item) => {
          const isSelected = activeTheme === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => handleSelect(item.value)}
              title={`${item.label} theme`}
              aria-label={`${item.label} theme`}
              aria-pressed={isSelected}
              className={cn(
                'yindra-press yindra-focus inline-flex items-center justify-center h-7 w-7 rounded-md cursor-pointer',
                isSelected
                  ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {item.icon}
            </button>
          );
        })}
      </div>
    );
  }

  // Deterministic icon during SSR and initial mount prevents hydration mismatch
  const currentTheme: ThemePreference = mounted ? theme : 'system';
  const nextTheme = ORDER[(ORDER.indexOf(currentTheme) + 1) % ORDER.length];

  const label =
    currentTheme === 'light'
      ? 'Theme: Light (click for Dark)'
      : currentTheme === 'dark'
      ? 'Theme: Dark (click for System)'
      : 'Theme: System (click for Light)';

  return (
    <button
      type="button"
      onClick={() => handleSelect(nextTheme)}
      aria-label={label}
      title={label}
      className={cn(
        'yindra-press yindra-focus flex items-center justify-center h-8 w-8 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer',
        className
      )}
    >
      {currentTheme === 'light' ? (
        <Sun className="w-4 h-4" />
      ) : currentTheme === 'dark' ? (
        <Moon className="w-4 h-4" />
      ) : (
        <Monitor className="w-4 h-4" />
      )}
    </button>
  );
}
