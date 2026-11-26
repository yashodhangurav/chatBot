'use client';

import React, { useRef, useEffect } from 'react';
import { X, Volume2, Sliders, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SpeechLanguage } from '@/hooks/useSpeechRecognition';

export interface VoiceSettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  inputLanguage: SpeechLanguage;
  onChangeInputLanguage: (lang: SpeechLanguage) => void;
  voices: SpeechSynthesisVoice[];
  selectedVoice: SpeechSynthesisVoice | null;
  isIndianVoice: boolean;
  onSelectVoice: (voice: SpeechSynthesisVoice) => void;
  rate: number;
  onChangeRate: (rate: number) => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onTestVoice: (text: string) => void;
  isSpeakingTest?: boolean;
}

export function VoiceSettingsPopover({
  isOpen,
  onClose,
  inputLanguage,
  onChangeInputLanguage,
  voices = [],
  selectedVoice = null,
  isIndianVoice = false,
  onSelectVoice,
  rate = 0.95,
  onChangeRate,
  autoSpeak = false,
  onToggleAutoSpeak,
  onTestVoice,
}: VoiceSettingsPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasIndianVoiceOnDevice = voices.some((v) => {
    const lang = v.lang.replace('_', '-').toLowerCase();
    return lang.startsWith('en-in');
  });

  const testPhrase = 'Hello! I am your AI assistant. How can I help you today?';

  return (
    <div
      ref={popoverRef}
      className="yindra-popover-enter absolute top-14 right-3 z-40 w-[330px] sm:w-[360px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-popover)] p-4 text-xs yindra-surface select-none"
    >
      {/* Popover Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <Sliders className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Voice Settings</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice settings"
          title="Close voice settings"
          className="yindra-press p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="py-3 space-y-4">
        {/* 1. Input Language Section */}
        <div>
          <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
            Input Language (Speech-to-Text)
          </label>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onChangeInputLanguage('en-IN')}
              className={cn(
                'yindra-press flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium cursor-pointer',
                inputLanguage === 'en-IN'
                  ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {inputLanguage === 'en-IN' && <Check className="w-3 h-3 text-[var(--status-online)]" />}
              <span>English (India)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeInputLanguage('hi-IN')}
              className={cn(
                'yindra-press flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium cursor-pointer',
                inputLanguage === 'hi-IN'
                  ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {inputLanguage === 'hi-IN' && <Check className="w-3 h-3 text-[var(--status-online)]" />}
              <span>Hindi (India)</span>
            </button>
          </div>
        </div>

        {/* 2. Output Voice Section */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Output Voice (Text-to-Speech)
            </label>
            {hasIndianVoiceOnDevice && (
              <span className="text-[10px] text-[var(--status-online)] font-medium">
                en-IN Available
              </span>
            )}
          </div>

          {voices.length > 0 ? (
            <select
              value={selectedVoice?.name || ''}
              onChange={(e) => {
                const found = voices.find((v) => v.name === e.target.value);
                if (found) onSelectVoice(found);
              }}
              className="yindra-focus w-full text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-[var(--text-primary)] cursor-pointer"
            >
              {voices.map((v) => {
                const isEnIn = v.lang.replace('_', '-').toLowerCase().startsWith('en-in');
                return (
                  <option key={`${v.name}_${v.lang}`} value={v.name}>
                    {v.name} ({v.lang}){isEnIn ? ' - Indian English' : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] italic">Detecting system voices...</p>
          )}

          <div className="mt-1.5 text-[11px] leading-relaxed">
            {isIndianVoice ? (
              <p className="text-[var(--status-online)]">
                Indian English voice selected: {selectedVoice?.name} ({selectedVoice?.lang})
              </p>
            ) : hasIndianVoiceOnDevice ? (
              <p className="text-[var(--text-secondary)]">
                Active voice: {selectedVoice?.name} ({selectedVoice?.lang})
              </p>
            ) : (
              <p className="text-[var(--status-warning)]">
                No Indian English voice installed on this device. Using fallback: {selectedVoice?.name} ({selectedVoice?.lang})
              </p>
            )}
          </div>
        </div>

        {/* 3. Speech Speed Slider */}
        <div>
          <div className="flex items-center justify-between text-xs text-[var(--text-primary)] mb-1">
            <span className="font-medium">Speech Speed</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] font-medium">
              {rate.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min="0.7"
            max="1.2"
            step="0.05"
            value={rate}
            onChange={(e) => onChangeRate(parseFloat(e.target.value))}
            className="w-full accent-[var(--accent-primary)] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[var(--text-secondary)] mt-0.5">
            <span>0.7x (Slow)</span>
            <span>0.95x (Default)</span>
            <span>1.2x (Fast)</span>
          </div>
        </div>

        {/* 4. Auto-speak Switch */}
        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <p className="font-medium text-[var(--text-primary)]">Auto-speak</p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Read responses aloud when complete
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            aria-label="Toggle auto-speak"
            className={cn(
              'relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none',
              autoSpeak ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-active)]'
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out',
                autoSpeak ? 'translate-x-4' : 'translate-x-0'
              )}
            />
          </button>
        </div>

        {/* 5. Test Voice Button */}
        <div className="pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onTestVoice(testPhrase)}
            className="yindra-press w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Test Voice</span>
          </button>
        </div>
      </div>
    </div>
  );
}
