'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'main' | 'elevated' | 'subtle';
  radius?: 'sm' | 'card' | 'floating' | 'sidebar';
  hoverLift?: boolean;
}

const RADIUS_CLASS = {
  sm: 'rounded-[12px]',
  card: 'rounded-[22px]',
  floating: 'rounded-[26px]',
  sidebar: 'rounded-[30px]',
};

const SURFACE_CLASS = {
  main: 'glass-surface',
  elevated: 'glass-surface-elevated',
  subtle: 'glass-surface-subtle',
};

export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  ({ className, surface = 'main', radius = 'card', hoverLift = false, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          SURFACE_CLASS[surface],
          RADIUS_CLASS[radius],
          'transition-[background-color,border-color,box-shadow,transform] duration-200',
          hoverLift && 'hover:-translate-y-0.5 hover:shadow-[var(--shadow-glass-popover)]',
          className
        )}
        {...props}
      />
    );
  }
);
GlassCard.displayName = 'GlassCard';
