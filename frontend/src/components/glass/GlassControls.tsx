'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface GlassTabItem<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export function GlassTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  size = 'sm',
}: {
  items: GlassTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
  size?: 'xs' | 'sm';
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-0.5 shadow-[var(--glass-highlight-inset)]',
        className
      )}
    >
      {items.map((item) => {
        const isSelected = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            aria-pressed={isSelected}
            title={item.label}
            className={cn(
              'yindra-press yindra-focus inline-flex items-center justify-center gap-1.5 rounded-[11px] font-medium cursor-pointer flex-1',
              size === 'xs' ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs',
              isSelected
                ? 'bg-[var(--glass-active)] [background-image:var(--glass-gloss-sheen-elevated)] text-[var(--text-primary)] shadow-[var(--glass-highlight-inset),var(--shadow-glass-pill)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            {item.icon}
            {item.label && <span>{item.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function GlassToggle({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-label={ariaLabel}
      aria-pressed={checked}
      className={cn(
        'relative inline-flex h-6 w-10 flex-shrink-0 cursor-pointer rounded-full border p-0.5 transition-colors duration-200 ease-in-out focus:outline-none',
        checked
          ? 'bg-[var(--accent-primary)] border-transparent'
          : 'bg-[var(--bg-secondary)] border-[var(--glass-divider)]'
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-[18px] w-[18px] transform rounded-full bg-white dark:bg-[#16171A] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          checked ? 'translate-x-4' : 'translate-x-0'
        )}
      />
    </button>
  );
}

export function GlassLoader({
  label = 'Loading...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'glass-surface-subtle inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-[var(--text-secondary)]',
        className
      )}
      aria-label={label}
    >
      <span className="flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-primary)] yindra-dot yindra-dot-1" />
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-secondary)] yindra-dot yindra-dot-2" />
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] yindra-dot yindra-dot-3" />
      </span>
      {label && <span>{label}</span>}
    </div>
  );
}
