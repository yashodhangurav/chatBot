'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface GlassModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  ariaLabel?: string;
}

export function GlassModal({
  isOpen,
  onClose,
  children,
  maxWidthClass = 'max-w-md',
  ariaLabel,
}: GlassModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="yindra-fade-enter fixed inset-0 bg-black/25 dark:bg-black/55 backdrop-blur-xs"
        onClick={onClose}
      />
      <div
        className={cn(
          'yindra-popover-enter glass-surface-elevated relative w-full rounded-[24px] p-5 sm:p-6 z-10',
          maxWidthClass
        )}
      >
        {children}
      </div>
    </div>
  );
}

export interface GlassPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}

export function GlassPopover({
  isOpen,
  onClose,
  children,
  className,
}: GlassPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={ref}
      className={cn(
        'yindra-popover-enter glass-surface-elevated rounded-[20px] z-40',
        className
      )}
    >
      {children}
    </div>
  );
}

export const GlassDropdown = GlassPopover;

export function GlassTooltip({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('group/tooltip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 whitespace-nowrap rounded-[10px] glass-surface-elevated px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] opacity-0 translate-y-1 transition-all duration-150 group-hover/tooltip:opacity-100 group-hover/tooltip:translate-y-0 z-50"
      >
        {label}
      </span>
    </span>
  );
}

export function GlassToast({
  tone = 'info',
  children,
  onDismiss,
  className,
}: {
  tone?: 'info' | 'danger' | 'success';
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'yindra-popover-enter glass-surface-subtle flex items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-xs',
        tone === 'danger' && 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]',
        tone === 'success' && 'border-[var(--glass-border-strong)] text-[var(--text-primary)]',
        tone === 'info' && 'text-[var(--text-primary)]',
        className
      )}
    >
      <div className="flex-1 min-w-0 leading-relaxed">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
