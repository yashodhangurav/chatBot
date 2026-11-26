'use client';

import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/components/providers/ThemeProvider';
import { ThemePreference } from '@/types/user';
import { GlassTabs } from '@/components/glass';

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
    return (
      <GlassTabs<ThemePreference>
        size="xs"
        className={className}
        ariaLabel="Theme preference"
        value={activeTheme}
        onChange={handleSelect}
        items={[
          { value: 'light', label: '', icon: <Sun className="w-3.5 h-3.5" /> },
          { value: 'system', label: '', icon: <Monitor className="w-3.5 h-3.5" /> },
          { value: 'dark', label: '', icon: <Moon className="w-3.5 h-3.5" /> },
        ]}
      />
    );
  }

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
        'yindra-press yindra-focus flex items-center justify-center h-8 w-8 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer',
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
