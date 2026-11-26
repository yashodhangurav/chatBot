'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  X,
  Square,
  RotateCcw,
  Languages,
  AlertCircle,
  Volume2,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSpeechRecognition, SpeechLanguage } from '@/hooks/useSpeechRecognition';
import { YindraLogo } from '@/components/ui/YindraLogo';

export type VoiceModeState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

interface VoiceModeOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onSendMessage: (message: string) => void;
  isLoading: boolean;
  onStopGeneration: () => void;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  onSpeakText: (text: string, id: string) => void;
  latestAssistantMessage?: { id: string; content: string; status?: string } | null;
  inputLanguage: SpeechLanguage;
  onChangeInputLanguage: (lang: SpeechLanguage) => void;
}

export function VoiceModeOverlay({
  isOpen,
  onClose,
  onSendMessage,
  isLoading,
  onStopGeneration,
  isSpeaking,
  onStopSpeaking,
  onSpeakText,
  latestAssistantMessage,
  inputLanguage,
  onChangeInputLanguage,
}: VoiceModeOverlayProps) {
  const [userTranscript, setUserTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [lastSentText, setLastSentText] = useState<string>('');
  const [manualError, setManualError] = useState<string | null>(null);
  const spokenResponseIdRef = useRef<string | null>(null);
  const autoListenAfterSpeechRef = useRef<boolean>(true);

  const {
    isListening,
    isSupported,
    error: speechError,
    startListening,
    stopListening,
    setLanguage,
  } = useSpeechRecognition({
    initialLanguage: inputLanguage || 'hi-IN',
    onTranscriptChange: (text) => {
      setInterimTranscript(text);
      if (text.trim()) {
        setUserTranscript(text);
      }
    },
    onError: (err) => {
      setManualError(err);
    },
    onEnd: () => {
      setInterimTranscript('');
    },
  });

  const activeError = manualError || speechError;

  let currentState: VoiceModeState = 'idle';
  if (activeError) {
    currentState = 'error';
  } else if (isListening) {
    currentState = 'listening';
  } else if (isLoading) {
    currentState = 'processing';
  } else if (isSpeaking) {
    currentState = 'speaking';
  } else {
    currentState = 'idle';
  }

  const handleStopConversation = useCallback(() => {
    if (isListening) stopListening();
    if (isLoading) onStopGeneration();
    if (isSpeaking) onStopSpeaking();
    autoListenAfterSpeechRef.current = false;
    setManualError(null);
  }, [isListening, stopListening, isLoading, onStopGeneration, isSpeaking, onStopSpeaking]);

  const handleExit = useCallback(() => {
    handleStopConversation();
    onClose();
  }, [handleStopConversation, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleExit]);

  useEffect(() => {
    if (!isOpen) return;

    if (!isSpeaking && !isLoading && spokenResponseIdRef.current && autoListenAfterSpeechRef.current) {
      const timer = setTimeout(() => {
        if (isOpen && !isSpeaking && !isLoading && !isListening) {
          try {
            startListening();
          } catch {
            // Ignore if already listening
          }
        }
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [isSpeaking, isLoading, isOpen, isListening, startListening]);

  useEffect(() => {
    if (!isOpen) return;

    if (
      latestAssistantMessage &&
      latestAssistantMessage.content &&
      latestAssistantMessage.status === 'complete' &&
      spokenResponseIdRef.current !== latestAssistantMessage.id
    ) {
      spokenResponseIdRef.current = latestAssistantMessage.id;
      onSpeakText(latestAssistantMessage.content, latestAssistantMessage.id);
    }
  }, [latestAssistantMessage, isOpen, onSpeakText]);

  useEffect(() => {
    if (isOpen && isSupported) {
      const timer = setTimeout(() => {
        startListening();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isSupported, startListening]);

  const handleCentralMicClick = useCallback(() => {
    setManualError(null);

    if (isSpeaking) {
      onStopSpeaking();
      startListening();
      return;
    }

    if (isLoading) {
      onStopGeneration();
      return;
    }

    if (isListening) {
      stopListening();
      const textToSend = (interimTranscript || userTranscript).trim();
      if (textToSend) {
        setLastSentText(textToSend);
        onSendMessage(textToSend);
        setInterimTranscript('');
      }
    } else {
      autoListenAfterSpeechRef.current = true;
      startListening();
    }
  }, [
    isSpeaking,
    onStopSpeaking,
    startListening,
    isLoading,
    onStopGeneration,
    isListening,
    stopListening,
    interimTranscript,
    userTranscript,
    onSendMessage,
  ]);

  const handleSubmitSpeech = useCallback(() => {
    const textToSend = (interimTranscript || userTranscript).trim();
    if (textToSend && textToSend !== lastSentText) {
      setLastSentText(textToSend);
      onSendMessage(textToSend);
      setInterimTranscript('');
    }
  }, [interimTranscript, userTranscript, lastSentText, onSendMessage]);

  const handleSendCurrentTranscript = () => {
    if (isListening) stopListening();
    handleSubmitSpeech();
  };

  const handleToggleLanguage = () => {
    const nextLang: SpeechLanguage = inputLanguage === 'hi-IN' ? 'en-IN' : 'hi-IN';
    setLanguage(nextLang);
    onChangeInputLanguage(nextLang);
    if (isListening) {
      stopListening();
      setTimeout(() => startListening(), 250);
    }
  };

  const handleRetry = () => {
    setManualError(null);
    if (lastSentText) {
      onSendMessage(lastSentText);
    } else {
      startListening();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="YINDRA Voice Mode"
      className="yindra-fade-enter fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg-primary)] text-[var(--text-primary)] p-6 md:p-10 select-none"
    >
      {/* Top Header: Brand, Language Indicator & Exit Button */}
      <div className="flex items-center justify-between w-full max-w-3xl mx-auto">
        <div className="flex items-center gap-2.5">
          <YindraLogo size={24} />
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm tracking-tight text-[var(--text-primary)]">YINDRA</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] uppercase">
              Voice Mode
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Badge */}
          <button
            type="button"
            onClick={handleToggleLanguage}
            title={`Active language: ${inputLanguage === 'hi-IN' ? 'Hindi (India)' : 'English (India)'}. Click to switch.`}
            className="yindra-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>{inputLanguage === 'hi-IN' ? 'Hindi (India)' : 'English (India)'}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
          </button>

          {/* Exit Voice Mode Button */}
          <button
            type="button"
            onClick={handleExit}
            aria-label="Exit Voice Mode"
            title="Exit Voice Mode (Esc)"
            className="yindra-press p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Section: Large Microphone Button & Minimal Circular Waveform */}
      <div className="flex-1 flex flex-col items-center justify-center py-6 max-w-xl mx-auto w-full text-center">
        <div className="relative flex items-center justify-center my-6">
          {currentState === 'listening' && (
            <>
              <div className="absolute w-44 h-44 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] animate-voice-ripple-1 pointer-events-none" />
              <div className="absolute w-56 h-56 rounded-full border border-[var(--border-subtle)] animate-voice-ripple-2 pointer-events-none" />
            </>
          )}

          {currentState === 'speaking' && (
            <>
              <div className="absolute w-48 h-48 rounded-full border border-[var(--accent-lavender)]/40 bg-[var(--accent-soft)] animate-voice-ripple-1 pointer-events-none" />
              <div className="absolute w-60 h-60 rounded-full border border-[var(--border-subtle)] animate-voice-ripple-2 pointer-events-none" />
            </>
          )}

          {currentState === 'processing' && (
            <div className="absolute w-40 h-40 rounded-full border-2 border-t-[var(--accent-primary)] border-r-[var(--border-subtle)] border-b-[var(--border-subtle)] border-l-[var(--border-subtle)] animate-spin pointer-events-none" />
          )}

          {currentState === 'error' && (
            <div className="absolute w-36 h-36 rounded-full border border-[var(--danger-border)] bg-[var(--danger-soft)] pointer-events-none" />
          )}

          <button
            type="button"
            onClick={handleCentralMicClick}
            aria-label={
              currentState === 'listening'
                ? 'Listening. Click to stop and send'
                : currentState === 'speaking'
                ? 'Speaking. Click to interrupt'
                : currentState === 'processing'
                ? 'Processing. Click to stop'
                : 'Click to start speaking'
            }
            className={cn(
              'yindra-press relative z-10 flex items-center justify-center w-32 h-32 md:w-36 md:h-36 rounded-full transition-colors duration-200 cursor-pointer focus:outline-none border shadow-[var(--shadow-sm)]',
              currentState === 'listening' &&
                'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white',
              currentState === 'speaking' &&
                'bg-[var(--bg-secondary)] border-[var(--accent-border)] text-[var(--text-primary)]',
              currentState === 'processing' &&
                'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
              currentState === 'error' &&
                'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]',
              currentState === 'idle' &&
                'bg-[var(--bg-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)]'
            )}
          >
            {currentState === 'listening' && (
              <div className="flex flex-col items-center gap-1">
                <Mic className="w-9 h-9 text-white" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-white">
                  Tap to Send
                </span>
              </div>
            )}

            {currentState === 'speaking' && (
              <div className="flex items-center justify-center gap-1.5 h-10">
                <div className="w-1 h-7 bg-[var(--text-primary)] rounded-full animate-wave-bar-1" />
                <div className="w-1 h-9 bg-[var(--text-primary)] rounded-full animate-wave-bar-2" />
                <div className="w-1 h-12 bg-[var(--text-primary)] rounded-full animate-wave-bar-3" />
                <div className="w-1 h-8 bg-[var(--text-primary)] rounded-full animate-wave-bar-4" />
                <div className="w-1 h-6 bg-[var(--text-primary)] rounded-full animate-wave-bar-5" />
              </div>
            )}

            {currentState === 'processing' && (
              <div className="flex flex-col items-center gap-1.5">
                <Loader2 className="w-8 h-8 text-[var(--accent-primary)] animate-spin" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  Processing
                </span>
              </div>
            )}

            {currentState === 'error' && (
              <div className="flex flex-col items-center gap-1 text-[var(--danger)]">
                <AlertCircle className="w-9 h-9" />
                <span className="text-[10px] font-mono uppercase tracking-wider">Retry</span>
              </div>
            )}

            {currentState === 'idle' && (
              <div className="flex flex-col items-center gap-1">
                <Mic className="w-9 h-9 text-[var(--text-primary)]" />
                <span className="text-[10px] font-mono text-[var(--text-secondary)] uppercase tracking-wider">
                  Tap to Speak
                </span>
              </div>
            )}
          </button>
        </div>

        {/* State Indicators */}
        <div className="h-8 flex items-center justify-center mb-4">
          {currentState === 'listening' && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--accent-border)] text-xs text-[var(--text-primary)]">
              <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] animate-pulse" />
              <span>
                Listening in {inputLanguage === 'hi-IN' ? 'Hindi' : 'English'}... Speak now
              </span>
            </div>
          )}

          {currentState === 'processing' && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              <span>YINDRA is processing your request...</span>
            </div>
          )}

          {currentState === 'speaking' && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>YINDRA is speaking...</span>
            </div>
          )}

          {currentState === 'error' && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
              <AlertCircle className="w-3.5 h-3.5" />
              <span className="truncate max-w-sm">{activeError || 'Something went wrong.'}</span>
            </div>
          )}

          {currentState === 'idle' && (
            <p className="text-xs text-[var(--text-secondary)]">
              Tap the microphone to speak in {inputLanguage === 'hi-IN' ? 'Hindi' : 'English'}
            </p>
          )}
        </div>

        {/* Transcripts Display Area */}
        <div className="w-full max-h-48 overflow-y-auto px-4 space-y-3 text-left">
          {(userTranscript || interimTranscript) && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs">
              <span className="block font-mono text-[10px] uppercase text-[var(--text-secondary)] mb-1">
                You said:
              </span>
              <p className="text-[var(--text-primary)] text-sm leading-relaxed">
                {interimTranscript || userTranscript}
              </p>
            </div>
          )}

          {latestAssistantMessage?.content && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-xs">
              <span className="block font-mono text-[10px] uppercase text-[var(--accent-primary)] dark:text-[var(--accent-lavender)] mb-1">
                YINDRA:
              </span>
              <p className="text-[var(--text-primary)] text-sm leading-relaxed line-clamp-4">
                {latestAssistantMessage.content}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Controls */}
      <div className="flex items-center justify-center gap-3 w-full max-w-md mx-auto pt-4 border-t border-[var(--border-subtle)]">
        {(isListening || isLoading || isSpeaking) && (
          <button
            type="button"
            onClick={handleStopConversation}
            className="yindra-press flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop Conversation</span>
          </button>
        )}

        {isListening && (interimTranscript || userTranscript) && (
          <button
            type="button"
            onClick={handleSendCurrentTranscript}
            className="yindra-press flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-xs font-medium text-white cursor-pointer"
          >
            <span>Send Now</span>
          </button>
        )}

        {currentState === 'error' && (
          <button
            type="button"
            onClick={handleRetry}
            className="yindra-press flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--danger)] hover:bg-[var(--danger-hover)] text-xs font-medium text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleExit}
          className="yindra-press flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span>Exit Voice Mode</span>
        </button>
      </div>
    </div>
  );
}
