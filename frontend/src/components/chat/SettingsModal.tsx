'use client';

import React from 'react';
import Link from 'next/link';
import { X, Trash2, Volume2, User as UserIcon, LogOut, ExternalLink, Sun, Monitor, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AiModelInfo } from '@/types/chat';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import { useTheme } from '@/components/providers/ThemeProvider';
import { cn } from '@/lib/utils';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClearAll: () => void;
  conversationCount: number;
  user?: SafeUserDTO | null;
  onLogout?: () => void;
  models?: AiModelInfo[];
  voices?: SpeechSynthesisVoice[];
  selectedVoice?: SpeechSynthesisVoice | null;
  isIndianVoice?: boolean;
  rate?: number;
  autoSpeak?: boolean;
  onSelectVoice?: (voice: SpeechSynthesisVoice) => void;
  onChangeRate?: (rate: number) => void;
  onTestVoice?: (text: string) => void;
  onToggleAutoSpeak?: () => void;
  onThemePreferenceChange?: (theme: ThemePreference) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  onClearAll,
  conversationCount,
  user = null,
  onLogout,
  models = [],
  voices = [],
  selectedVoice = null,
  isIndianVoice = false,
  rate = 0.95,
  autoSpeak = false,
  onSelectVoice,
  onChangeRate,
  onTestVoice,
  onToggleAutoSpeak,
  onThemePreferenceChange,
}: SettingsModalProps) {
  const { theme, mounted, setTheme } = useTheme();

  if (!isOpen) return null;

  const activeTheme: ThemePreference = mounted ? theme : 'system';
  const themeOptions: { value: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { value: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
    { value: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
    { value: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  const handleSelectTheme = (next: ThemePreference) => {
    setTheme(next);
    onThemePreferenceChange?.(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="yindra-fade-enter fixed inset-0 bg-black/45"
        onClick={onClose}
      />

      <div className="yindra-popover-enter relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-popover)] p-6 z-10 yindra-surface">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="yindra-press rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-5 text-sm">
          {/* Appearance / Theme Section */}
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Appearance
            </h3>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
              {themeOptions.map((item) => {
                const selected = activeTheme === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleSelectTheme(item.value)}
                    aria-pressed={selected}
                    className={cn(
                      'yindra-press flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium cursor-pointer',
                      selected
                        ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Section */}
          {user && (
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                Account
              </h3>
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      {user.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {user.email}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-primary)] font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                    {user.role}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href="/profile"
                    onClick={onClose}
                    className="yindra-press flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)]"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>Manage Profile</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </Link>
                  {onLogout && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onLogout();
                      }}
                      className="h-8 text-xs font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5 mr-1.5" />
                      Sign out
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* AI Models & Providers Status */}
          {models.length > 0 && (
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                Configured AI Providers
              </h3>
              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-2.5">
                {models.map((m) => (
                  <div key={`${m.provider}_${m.model}`} className="flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-medium text-[var(--text-primary)]">
                        {m.name}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--text-secondary)] truncate">
                        {m.model} · {m.type}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 text-[11px] font-medium flex-shrink-0',
                        m.status === 'available' && 'text-[var(--status-online)]',
                        m.status === 'offline' && 'text-[var(--danger)]',
                        m.status === 'not_configured' && 'text-[var(--text-muted)]'
                      )}
                    >
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          m.status === 'available' && 'bg-[var(--status-online)]',
                          m.status === 'offline' && 'bg-[var(--danger)]',
                          m.status === 'not_configured' && 'bg-[var(--text-muted)]'
                        )}
                      />
                      {m.status === 'available'
                        ? 'Available'
                        : m.status === 'offline'
                        ? 'Offline'
                        : 'Not configured'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Text-To-Speech (TTS) Settings */}
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Text-to-Speech (TTS)
            </h3>
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  Assistant Voice
                </label>
                {voices && voices.length > 0 ? (
                  <select
                    value={selectedVoice?.name || ''}
                    onChange={(e) => {
                      const found = voices.find((v) => v.name === e.target.value);
                      if (found && onSelectVoice) {
                        onSelectVoice(found);
                      }
                    }}
                    className="yindra-focus w-full text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-[var(--text-primary)]"
                  >
                    {voices.map((v) => {
                      const isEnIn = v.lang.replace('_', '-').toLowerCase().startsWith('en-in');
                      return (
                        <option key={`${v.name}_${v.lang}`} value={v.name}>
                          {v.name} ({v.lang}){isEnIn ? ' — English (India)' : ''}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">Loading system voices...</p>
                )}

                {selectedVoice && (
                  <div className="mt-2 text-[11px] leading-relaxed">
                    {isIndianVoice ? (
                      <span className="inline-flex items-center gap-1.5 text-[var(--status-online)] font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-online)]"></span>
                        Active voice: {selectedVoice.name} ({selectedVoice.lang}) — English (India)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[var(--status-warning)] font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-warning)]"></span>
                        Fallback voice: {selectedVoice.name} ({selectedVoice.lang})
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[var(--text-primary)] mb-1">
                  <span>Speech Rate</span>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                    {rate.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.7"
                  max="1.2"
                  step="0.05"
                  value={rate}
                  onChange={(e) => onChangeRate?.(parseFloat(e.target.value))}
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[var(--text-secondary)] mt-0.5">
                  <span>0.7x (Slow)</span>
                  <span>0.95x (Default)</span>
                  <span>1.2x (Fast)</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Auto-speak Responses
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Read assistant answers aloud when complete
                  </p>
                </div>
                {onToggleAutoSpeak && (
                  <button
                    type="button"
                    onClick={onToggleAutoSpeak}
                    aria-label="Toggle auto-speak responses"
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
                )}
              </div>

              {onTestVoice && (
                <button
                  type="button"
                  onClick={() =>
                    onTestVoice('Hello! I am YINDRA. How can I help you with programming today?')
                  }
                  className="yindra-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Test voice</span>
                </button>
              )}
            </div>
          </div>

          {/* Data controls */}
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Data Management
            </h3>
            <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
              <div>
                <p className="font-medium text-[var(--text-primary)]">Conversation History</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {conversationCount} visible conversation{conversationCount === 1 ? '' : 's'}
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (window.confirm('Delete all stored conversation history?')) {
                    onClearAll();
                    onClose();
                  }
                }}
                disabled={conversationCount === 0}
                className="h-8 text-xs font-medium"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Clear All
              </Button>
            </div>
          </div>

          {/* About section */}
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              About
            </h3>
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Application</span>
                <span className="font-medium text-[var(--text-primary)]">YINDRA</span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Edition</span>
                <span className="font-mono text-[11px] text-[var(--text-primary)]">
                  Programming AI Assistant
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Speech Engine</span>
                <span className="text-[var(--text-primary)] font-medium text-xs">
                  Web Speech API
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Persistence</span>
                <span className="font-mono text-[11px] text-[var(--text-primary)]">
                  MongoDB Atlas
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-[var(--border-subtle)]">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs h-8 px-4">
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
