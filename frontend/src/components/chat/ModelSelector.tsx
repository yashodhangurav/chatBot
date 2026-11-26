'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, RefreshCw } from 'lucide-react';
import { AiModelInfo, AiProvider, ModelAvailabilityStatus } from '@/types/chat';
import { cn } from '@/lib/utils';

interface ModelSelectorProps {
  models: AiModelInfo[];
  selectedProvider: AiProvider;
  selectedModel: string;
  onSelectModel: (provider: AiProvider, model: string) => void;
  onRefreshModels?: () => void;
  isLoadingModels?: boolean;
  disabled?: boolean;
  direction?: 'up' | 'down';
}

function StatusDot({ status }: { status: ModelAvailabilityStatus }) {
  return (
    <span
      className={cn(
        'inline-block w-2 h-2 rounded-full flex-shrink-0',
        status === 'available' && 'bg-[var(--status-online)]',
        status === 'offline' && 'bg-[var(--danger)]',
        status === 'not_configured' && 'bg-[var(--text-muted)]'
      )}
      aria-label={
        status === 'available'
          ? 'Available'
          : status === 'offline'
            ? 'Offline'
            : 'Not configured'
      }
    />
  );
}

function MorphingModelLabel({ text }: { text: string }) {
  const [width, setWidth] = useState<number | 'auto'>('auto');
  const measureRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (measureRef.current) {
        setWidth(measureRef.current.offsetWidth);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [text]);

  return (
    <span
      className="relative inline-flex items-center justify-center overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]"
      style={{ width }}
    >
      <span ref={measureRef} className="invisible whitespace-nowrap px-0.5">
        {text}
      </span>
      <span
        key={text}
        className="yindra-morph-in absolute inset-0 flex items-center justify-center whitespace-nowrap"
      >
        {text}
      </span>
    </span>
  );
}

export function ModelSelector({
  models,
  selectedProvider,
  selectedModel,
  onSelectModel,
  onRefreshModels,
  isLoadingModels = false,
  disabled = false,
  direction = 'up',
}: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hoverIndicator, setHoverIndicator] = useState({
    opacity: 0,
    top: 0,
    height: 44,
    scale: 0.96,
  });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const currentModel =
    models.find((m) => m.provider === selectedProvider && m.model === selectedModel) ||
    models.find((m) => m.provider === selectedProvider) ||
    models[0];

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && onRefreshModels) {
      onRefreshModels();
    }
  };

  if (!currentModel && models.length === 0) {
    if (isLoadingModels) {
      return (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <RefreshCw className="w-3 h-3 animate-spin" />
          <span>Loading models...</span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          onRefreshModels?.();
        }}
        disabled={disabled}
        className="yindra-press yindra-focus inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Select Model</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Morphing Selector Trigger */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select AI Model. Current: ${currentModel ? currentModel.name : 'Select Model'}`}
        title={
          currentModel
            ? `${currentModel.name} (${currentModel.model}) — ${currentModel.statusMessage || currentModel.status}`
            : 'Select AI Model'
        }
        className={cn(
          'yindra-press yindra-focus group inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200 select-none cursor-pointer',
          isOpen
            ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] text-[var(--text-primary)] shadow-[var(--shadow-glass-pill)]'
            : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]',
          'disabled:opacity-50 disabled:cursor-not-allowed'
        )}
      >
        {currentModel && <StatusDot status={currentModel.status} />}
        <span className="truncate max-w-[92px] sm:max-w-[165px]">
          <MorphingModelLabel text={currentModel ? currentModel.name : 'Select Model'} />
        </span>
        <ChevronDown
          className={cn(
            'w-3 h-3 text-[var(--text-muted)] transition-transform duration-200',
            isOpen && 'rotate-180 text-[var(--text-primary)]'
          )}
        />
      </button>

      {/* Spring Floating Dropdown Menu with Sliding Hover Highlight */}
      <div
        role="listbox"
        aria-label="Available AI Models"
        aria-hidden={!isOpen}
        style={{
          transformOrigin: direction === 'up' ? 'bottom left' : 'top left',
        }}
        onMouseLeave={() =>
          setHoverIndicator((prev) => ({
            ...prev,
            opacity: 0,
            scale: 0.96,
          }))
        }
        className={cn(
          'glass-surface-elevated absolute left-0 z-50 w-72 rounded-[22px] overflow-hidden transition-all duration-300',
          direction === 'up' ? 'bottom-full mb-2.5' : 'top-full mt-2.5',
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto ease-[cubic-bezier(0.34,1.56,0.64,1)]'
            : 'opacity-0 scale-95 translate-y-2 pointer-events-none ease-[cubic-bezier(0.175,0.885,0.32,1.275)]'
        )}
      >
        {/* Header with On-Demand Refresh */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--glass-divider)]">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Models
          </span>
          {onRefreshModels && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onRefreshModels();
              }}
              title="Refresh model availability"
              aria-label="Refresh model availability"
              className="yindra-press p-1 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
            >
              <RefreshCw className={cn('w-3 h-3', isLoadingModels && 'animate-spin')} />
            </button>
          )}
        </div>

        {/* Model Options List with Gliding Hover Pill */}
        <div className="relative p-1.5 flex flex-col gap-0.5 max-h-80 overflow-y-auto prompt-scrollbar">
          <div
            aria-hidden="true"
            style={{
              opacity: hoverIndicator.opacity,
              transform: `translateY(${hoverIndicator.top}px) scale(${hoverIndicator.scale})`,
              height: hoverIndicator.height,
            }}
            className="absolute left-1.5 right-1.5 top-0 rounded-[14px] bg-[var(--glass-hover)] pointer-events-none transition-[transform,height,opacity] duration-200 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]"
          />

          {models.map((item) => {
            const isSelected =
              item.provider === selectedProvider && item.model === selectedModel;

            return (
              <button
                key={`${item.provider}_${item.model}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={(e) => {
                  const target = e.currentTarget;
                  setHoverIndicator({
                    opacity: 1,
                    top: target.offsetTop,
                    height: target.offsetHeight,
                    scale: 1,
                  });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectModel(item.provider, item.model);
                  setIsOpen(false);
                }}
                className={cn(
                  'group relative z-10 w-full flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[14px] text-left cursor-pointer active:scale-[0.98] transition-transform duration-150',
                  isSelected && 'bg-[var(--glass-active)] border border-[var(--glass-border)] shadow-[var(--shadow-glass-pill)]'
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="mt-1.5">
                    <StatusDot status={item.status} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {item.name}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)] truncate">
                        {item.model}
                      </span>
                      {item.capabilities?.supportsVision && (
                        <span className="text-[9px] font-medium px-1.5 py-0.2 rounded-[6px] border border-[var(--glass-border)] text-[var(--text-secondary)]">
                          Vision
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {item.subtitle}
                    </p>
                    {item.status !== 'available' && item.statusMessage && (
                      <p className="text-[10px] text-[var(--danger)] mt-0.5 leading-snug">
                        {item.statusMessage}
                      </p>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[var(--text-primary)] flex-shrink-0 mt-1" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export { ModelSelector as GlassModelSelector };
