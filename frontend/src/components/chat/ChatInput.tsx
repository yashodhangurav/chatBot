'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ArrowUp, Square, Mic, MicOff, Languages, X, AudioLines } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSpeechRecognition, SpeechLanguage } from '@/hooks/useSpeechRecognition';
import { AiModelInfo, AiProvider } from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { ModelSelector } from './ModelSelector';

interface ChatInputProps {
  onSendMessage: (content: string) => void;
  isLoading?: boolean;
  onStopGeneration?: () => void;
  disabled?: boolean;
  onStartVoiceInput?: () => void;
  speechLanguage?: SpeechLanguage;
  onChangeSpeechLanguage?: (lang: SpeechLanguage) => void;
  onOpenVoiceMode?: () => void;
  // Multi-model selector props
  models?: AiModelInfo[];
  selectedProvider?: AiProvider;
  selectedModel?: string;
  onSelectModel?: (provider: AiProvider, model: string) => void;
  onRefreshModels?: () => void;
  isLoadingModels?: boolean;
  // Agent / Ask Mode Props
  chatMode?: ChatMode;
  onSelectChatMode?: (mode: ChatMode) => void;
}

export function ChatInput({
  onSendMessage,
  isLoading = false,
  onStopGeneration,
  disabled = false,
  onStartVoiceInput,
  speechLanguage,
  onChangeSpeechLanguage,
  onOpenVoiceMode,
  models = [],
  selectedProvider = 'gemini',
  selectedModel = '',
  onSelectModel,
  onRefreshModels,
  isLoadingModels = false,
  chatMode = 'ask',
  onSelectChatMode,
}: ChatInputProps) {
  const [content, setContent] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preSpeechContentRef = useRef<string>('');

  const {
    isListening,
    isSupported,
    language,
    error: speechError,
    startListening,
    stopListening,
    setLanguage,
    clearError: clearSpeechError,
  } = useSpeechRecognition({
    initialLanguage: 'en-IN',
    onTranscriptChange: (transcriptText) => {
      const prefix = preSpeechContentRef.current
        ? `${preSpeechContentRef.current.trim()} `
        : '';
      setContent(`${prefix}${transcriptText}`);
    },
    onEnd: () => {
      preSpeechContentRef.current = '';
    },
  });

  useEffect(() => {
    if (speechLanguage && speechLanguage !== language) {
      setLanguage(speechLanguage);
    }
  }, [speechLanguage, language, setLanguage]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [content]);

  useEffect(() => {
    if (speechError) {
      const timer = setTimeout(() => {
        clearSpeechError();
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [speechError, clearSpeechError]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLoading) return;
    if (isListening) {
      stopListening();
    }
    const trimmed = content.trim();
    if (!trimmed || disabled) return;
    onSendMessage(trimmed);
    setContent('');
    preSpeechContentRef.current = '';
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleToggleVoice = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      onStartVoiceInput?.();
      preSpeechContentRef.current = content;
      startListening();
    }
  }, [isListening, content, startListening, stopListening, onStartVoiceInput]);

  const handleToggleLanguage = useCallback(() => {
    const nextLang = language === 'en-IN' ? 'hi-IN' : 'en-IN';
    setLanguage(nextLang);
    onChangeSpeechLanguage?.(nextLang);
  }, [language, setLanguage, onChangeSpeechLanguage]);

  const isSendDisabled = !content.trim() || disabled;
  const isInputDisabled = disabled || isLoading;

  return (
    <div className="max-w-3xl mx-auto w-full px-3 sm:px-4 pb-3">
      {/* Voice Recognition Error Notice */}
      {speechError && (
        <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] text-xs text-[var(--danger)] transition-colors">
          <span className="flex-1 leading-relaxed">{speechError}</span>
          <button
            type="button"
            onClick={clearSpeechError}
            title="Dismiss"
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--danger)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Voice Recording Live Indicator Badge */}
      {isListening && (
        <div className="mb-2 flex items-center gap-2 px-3 py-1 rounded-full w-fit bg-[var(--bg-secondary)] border border-[var(--accent-border)] text-xs text-[var(--text-primary)]">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-primary)] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent-primary)]"></span>
          </span>
          <span className="font-medium text-[11px]">
            Listening in {language === 'en-IN' ? 'English (India)' : 'Hindi (India)'}...
          </span>
          <button
            type="button"
            onClick={stopListening}
            className="ml-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer font-medium"
          >
            Stop
          </button>
        </div>
      )}

      {/* Minimal Multiline Composer */}
      <form
        onSubmit={handleSubmit}
        className={cn(
          'relative flex flex-col rounded-2xl border bg-[var(--bg-input)] px-3.5 pt-2.5 pb-2 shadow-[var(--shadow-xs)] transition-[border-color,background-color,box-shadow] duration-200',
          isListening
            ? 'border-[var(--accent-primary)] bg-[var(--bg-primary)] shadow-[var(--focus-ring)]'
            : 'border-[var(--border-subtle)] focus-within:bg-[var(--bg-primary)] focus-within:border-[var(--accent-blue)] focus-within:shadow-[var(--focus-ring)]'
        )}
      >
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isLoading
              ? chatMode === 'agent'
                ? 'YINDRA Agent is working...'
                : 'YINDRA is generating a response...'
              : isListening
              ? `Listening in ${language === 'en-IN' ? 'English' : 'Hindi'}... speak now`
              : chatMode === 'agent'
              ? 'Give YINDRA an engineering task (inspect code, edit files, run checks)...'
              : 'Ask YINDRA anything about programming...'
          }
          disabled={isInputDisabled}
          rows={1}
          className="w-full resize-none border-0 bg-transparent px-1 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-0 max-h-44 disabled:opacity-70 leading-relaxed"
        />

        {/* Bottom Toolbar Row */}
        <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5 min-w-0">
            {onSelectChatMode && (
              <div
                role="group"
                aria-label="Interaction Mode"
                className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-0.5 flex-shrink-0"
              >
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSelectChatMode('ask')}
                  className={cn(
                    'yindra-press px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer disabled:opacity-50',
                    chatMode === 'ask'
                      ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Ask
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSelectChatMode('agent')}
                  className={cn(
                    'yindra-press px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer disabled:opacity-50',
                    chatMode === 'agent'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Agent
                </button>
              </div>
            )}

            {onSelectModel && (
              <ModelSelector
                models={models}
                selectedProvider={selectedProvider}
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
                onRefreshModels={onRefreshModels}
                isLoadingModels={isLoadingModels}
                disabled={isLoading}
                direction="up"
              />
            )}
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={handleToggleLanguage}
              disabled={isInputDisabled}
              aria-label={`Current speech recognition language is ${
                language === 'en-IN' ? 'English (India)' : 'Hindi (India)'
              }. Click to switch.`}
              title={`Speech language: ${
                language === 'en-IN' ? 'English (India)' : 'Hindi (India)'
              }. Click to switch.`}
              className="yindra-press yindra-focus flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-mono font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en-IN' ? 'EN' : 'HI'}</span>
            </button>

            {onOpenVoiceMode && (
              <button
                type="button"
                onClick={onOpenVoiceMode}
                disabled={isInputDisabled}
                aria-label="Enter Voice Mode"
                title="Open Voice Mode"
                className="yindra-press yindra-focus flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
              >
                <AudioLines className="w-4 h-4" />
              </button>
            )}

            {isListening ? (
              <button
                type="button"
                onClick={stopListening}
                aria-label="Stop recording"
                title="Stop listening"
                className="yindra-press yindra-focus flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:opacity-85 cursor-pointer"
              >
                <MicOff className="w-4 h-4 animate-pulse" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleVoice}
                disabled={isInputDisabled}
                aria-label={
                  isSupported
                    ? `Start voice input (${language === 'en-IN' ? 'English - India' : 'Hindi - India'})`
                    : 'Voice input not supported in this browser'
                }
                title={
                  isSupported
                    ? `Voice input (${language === 'en-IN' ? 'English - India' : 'Hindi - India'})`
                    : 'Voice input is not supported in this browser'
                }
                className="yindra-press yindra-focus flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}

            {isLoading ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop generating"
                title="Stop generating"
                className="yindra-press yindra-focus flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-85 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSendDisabled}
                aria-label="Send message"
                className={cn(
                  'yindra-press yindra-focus flex h-8 w-8 items-center justify-center rounded-lg transition-[background-color,transform,opacity] duration-150',
                  isSendDisabled
                    ? 'bg-[var(--bg-active)] text-[var(--text-muted)] cursor-not-allowed'
                    : 'bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-hover)] shadow-[var(--shadow-xs)] cursor-pointer'
                )}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </form>

      <div className="text-center mt-2">
        <p className="text-[11px] text-[var(--text-secondary)]">
          YINDRA can make mistakes. Verify critical code and architectural decisions.
        </p>
      </div>
    </div>
  );
}
