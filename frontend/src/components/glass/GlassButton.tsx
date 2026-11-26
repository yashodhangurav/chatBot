'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'glass' | 'subtle' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

const VARIANT_CLASS = {
  primary:
    'glass-gloss-pill bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)]',
  glass:
    'glass-surface-subtle glass-gloss-pill text-[var(--text-primary)] hover:bg-[var(--glass-hover)]',
  subtle:
    'bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-active)] border border-[var(--glass-divider)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]',
  destructive:
    'glass-gloss-pill bg-[var(--danger)] text-white hover:bg-[var(--danger-hover)]',
};

const SIZE_CLASS = {
  sm: 'h-8 px-3 rounded-[12px] text-xs',
  md: 'h-9 px-4 rounded-[14px] text-xs sm:text-sm',
  lg: 'h-10 px-5 rounded-[16px] text-sm',
  icon: 'h-8 w-8 rounded-[12px]',
};

export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  ({ className, variant = 'glass', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'yindra-press yindra-focus inline-flex items-center justify-center gap-1.5 font-medium select-none cursor-pointer disabled:opacity-45 disabled:pointer-events-none',
          VARIANT_CLASS[variant],
          SIZE_CLASS[size],
          className
        )}
        {...props}
      />
    );
  }
);
GlassButton.displayName = 'GlassButton';
