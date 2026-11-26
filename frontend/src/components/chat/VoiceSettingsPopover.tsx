'use client';

import React from 'react';
import { X, Volume2, Sliders } from 'lucide-react';
import { SpeechLanguage } from '@/hooks/useSpeechRecognition';
import { GlassButton, GlassPopover, GlassTabs, GlassToggle } from '@/components/glass';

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
  const hasIndianVoiceOnDevice = voices.some((v) => {
    const lang = v.lang.replace('_', '-').toLowerCase();
    return lang.startsWith('en-in');
  });

  const testPhrase = 'Hello! I am your AI assistant. How can I help you today?';

  return (
    <GlassPopover
      isOpen={isOpen}
      onClose={onClose}
      className="absolute top-16 right-3 z-40 w-[330px] sm:w-[360px] p-4 text-xs select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--glass-divider)]">
        <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <Sliders className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Voice Settings</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice settings"
          title="Close voice settings"
          className="yindra-press p-1 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="py-3 space-y-4">
        <div>
          <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
            Input Language (Speech-to-Text)
          </label>
          <GlassTabs<SpeechLanguage>
            className="w-full"
            ariaLabel="Speech input language"
            value={inputLanguage}
            onChange={onChangeInputLanguage}
            items={[
              { value: 'en-IN', label: 'English (India)' },
              { value: 'hi-IN', label: 'Hindi (India)' },
            ]}
          />
        </div>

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
              className="yindra-focus w-full text-xs rounded-[12px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-2 text-[var(--text-primary)] cursor-pointer"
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

        <div className="flex items-center justify-between pt-2 border-t border-[var(--glass-divider)]">
          <div>
            <p className="font-medium text-[var(--text-primary)]">Auto-speak</p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Read responses aloud when complete
            </p>
          </div>
          <GlassToggle
            checked={autoSpeak}
            onChange={onToggleAutoSpeak}
            ariaLabel="Toggle auto-speak"
          />
        </div>

        <div className="pt-2 border-t border-[var(--glass-divider)]">
          <GlassButton
            variant="glass"
            size="sm"
            onClick={() => onTestVoice(testPhrase)}
            className="w-full"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Test Voice</span>
          </GlassButton>
        </div>
      </div>
    </GlassPopover>
  );
}
