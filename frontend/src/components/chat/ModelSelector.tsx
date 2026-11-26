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

  const handleToggle = () => {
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
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <RefreshCw className="w-3 h-3 animate-spin" />
          <span>Loading models...</span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onRefreshModels?.()}
        disabled={disabled}
        className="yindra-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Select Model</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Selector Trigger */}
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select AI Model"
        title={
          currentModel
            ? `${currentModel.name} (${currentModel.model}) — ${currentModel.statusMessage || currentModel.status}`
            : 'Select AI Model'
        }
        className={cn(
          'yindra-press yindra-focus inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer select-none border',
          'bg-[var(--bg-primary)] border-[var(--border-subtle)]',
          'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
          'disabled:opacity-50 disabled:cursor-not-allowed'
        )}
      >
        {currentModel && <StatusDot status={currentModel.status} />}
        <span className="truncate max-w-[120px] sm:max-w-[160px]">
          {currentModel ? currentModel.name : 'Select Model'}
        </span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform duration-150',
            isOpen && 'rotate-180'
          )}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          role="listbox"
          aria-label="Available AI Models"
          className={cn(
            'yindra-popover-enter absolute left-0 z-50 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-popover)] overflow-hidden',
            direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          )}
        >
          {/* Header with On-Demand Refresh */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Models
            </span>
            {onRefreshModels && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRefreshModels();
                }}
                title="Refresh model availability"
                aria-label="Refresh model availability"
                className="yindra-press p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <RefreshCw className={cn('w-3 h-3', isLoadingModels && 'animate-spin')} />
              </button>
            )}
          </div>

          {/* Model Options List */}
          <div className="p-1.5 space-y-0.5">
            {models.map((item) => {
              const isSelected =
                item.provider === selectedProvider && item.model === selectedModel;

              return (
                <button
                  key={`${item.provider}_${item.model}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectModel(item.provider, item.model);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'yindra-press w-full flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer',
                    isSelected
                      ? 'bg-[var(--bg-active)]'
                      : 'hover:bg-[var(--bg-hover)]'
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="mt-1.5">
                      <StatusDot status={item.status} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)] truncate">
                          {item.model}
                        </span>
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
                    <Check className="w-3.5 h-3.5 text-[var(--accent-primary)] flex-shrink-0 mt-1" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
