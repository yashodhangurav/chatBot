import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

interface YindraLogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  variant?: 'mark' | 'full';
}

// Natural dimensions of /images/yindra-logo.png (801x762)
const FULL_LOGO_ASPECT = 801 / 762;

/**
 * Official YINDRA brand mark & full emblem.
 * Preserves original monochrome black-and-white owl illustration & typography
 * without gradients, color distortion, or aspect-ratio stretching.
 */
export function YindraLogo({
  size = 24,
  className = '',
  showWordmark = false,
  variant = 'mark',
}: YindraLogoProps) {
  if (variant === 'full') {
    const height = size;
    const width = Math.round(height * FULL_LOGO_ASPECT);

    return (
      <div className={cn('inline-flex items-center justify-center select-none', className)}>
        <Image
          src="/images/yindra-logo.png"
          alt="YINDRA Programming Chatbot"
          width={width}
          height={height}
          unoptimized
          priority
          style={{ width, height }}
          className="object-contain select-none pointer-events-none dark:invert dark:brightness-110"
        />
      </div>
    );
  }

  return (
    <div className={cn('inline-flex items-center gap-2 select-none', className)}>
      <Image
        src="/images/yindra-owl.png"
        alt="YINDRA"
        width={size}
        height={size}
        unoptimized
        style={{ width: size, height: size }}
        className="object-contain flex-shrink-0 select-none pointer-events-none dark:invert dark:brightness-110"
      />

      {showWordmark && (
        <span className="font-semibold tracking-tight text-sm text-[var(--text-primary)] leading-none">
          YINDRA
        </span>
      )}
    </div>
  );
}
