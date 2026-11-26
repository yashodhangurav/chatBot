'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type GlassInputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const GlassInput = React.forwardRef<HTMLInputElement, GlassInputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'yindra-focus w-full h-10 rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--glass-highlight-inset)] transition-[background-color,border-color,box-shadow] duration-200 focus:bg-[var(--glass-surface-elevated)] focus:border-[var(--glass-border-strong)]',
          className
        )}
        {...props}
      />
    );
  }
);
GlassInput.displayName = 'GlassInput';

export interface GlassSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function GlassSearch({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className,
}: GlassSearchProps) {
  return (
    <div className={cn('relative', className)}>
      <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="yindra-focus w-full h-10 rounded-[16px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] pl-10 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] shadow-[var(--glass-highlight-inset)] transition-[background-color,border-color,box-shadow] duration-200 focus:bg-[var(--glass-surface-elevated)] focus:border-[var(--glass-border-strong)]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="yindra-press absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
