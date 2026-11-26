'use client';

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';

export type SpeechLanguage = 'en-IN' | 'hi-IN';

export interface UseSpeechRecognitionOptions {
  initialLanguage?: SpeechLanguage;
  onTranscriptChange?: (transcript: string, isFinal: boolean) => void;
  onError?: (error: string) => void;
  onEnd?: () => void;
}

export interface UseSpeechRecognitionReturn {
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  isSupported: boolean;
  language: SpeechLanguage;
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  setLanguage: (lang: SpeechLanguage) => void;
  clearTranscript: () => void;
  clearError: () => void;
}

export const INPUT_LANG_STORAGE_KEY = 'gemini_chat_voice_input_lang';

// Minimal interface definitions for Web Speech API
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length: number;
      [index: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

function subscribe() {
  return () => {};
}

function getSupportedSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

function getServerSupportedSnapshot(): boolean {
  return false;
}

/**
 * Reusable React hook for browser Web Speech API (SpeechRecognition).
 * Supports real-time interim results, en-IN & hi-IN languages,
 * automatic silence detection, and graceful error handling.
 */
export function useSpeechRecognition({
  initialLanguage = 'en-IN',
  onTranscriptChange,
  onError,
  onEnd,
}: UseSpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  const isSupported = useSyncExternalStore(
    subscribe,
    getSupportedSnapshot,
    getServerSupportedSnapshot
  );

  const [isListening, setIsListening] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [language, setLanguageState] = useState<SpeechLanguage>(initialLanguage);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isStartingRef = useRef<boolean>(false);
  const isStoppingRef = useRef<boolean>(false);
  const languageRef = useRef<SpeechLanguage>(initialLanguage);
  const callbacksRef = useRef({ onTranscriptChange, onError, onEnd });

  // Update refs in effects to comply with React 19 rules
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    callbacksRef.current = { onTranscriptChange, onError, onEnd };
  }, [onTranscriptChange, onError, onEnd]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore error on unmount abort
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
  }, []);

  const stopListening = useCallback(() => {
    if (!recognitionRef.current || isStoppingRef.current) return;
    isStoppingRef.current = true;
    try {
      recognitionRef.current.stop();
    } catch {
      try {
        recognitionRef.current.abort();
      } catch {
        // Safe fallback
      }
    }
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognitionClass =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      const unsupportedMsg = 'Voice recognition is not supported in this browser. Please use Chrome, Edge, or Safari.';
      setError(unsupportedMsg);
      callbacksRef.current.onError?.(unsupportedMsg);
      return;
    }

    // Prevent multiple recognition sessions running simultaneously
    if (isListening || isStartingRef.current) {
      return;
    }

    // Clear previous errors and interim text
    setError(null);
    setInterimTranscript('');
    isStartingRef.current = true;
    isStoppingRef.current = false;

    try {
      // Abort any existing instance if still lingering
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Safe ignore
        }
        recognitionRef.current = null;
      }

      const recognition = new SpeechRecognitionClass();
      recognitionRef.current = recognition;

      // Automatically stops when the user finishes speaking (continuous = false)
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = languageRef.current;

      recognition.onstart = () => {
        isStartingRef.current = false;
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interimChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        if (finalChunk) {
          setTranscript((prev) => {
            const separator = prev && !prev.endsWith(' ') ? ' ' : '';
            const updated = prev ? `${prev}${separator}${finalChunk}` : finalChunk;
            callbacksRef.current.onTranscriptChange?.(updated, true);
            return updated;
          });
          setInterimTranscript('');
        } else if (interimChunk) {
          setInterimTranscript(interimChunk);
          callbacksRef.current.onTranscriptChange?.(interimChunk, false);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        isStartingRef.current = false;
        isStoppingRef.current = false;
        let errorMessage = 'An error occurred during voice recognition.';

        switch (event.error) {
          case 'not-allowed':
          case 'service-not-allowed':
            errorMessage = 'Microphone permission was denied. Please allow microphone access in your browser settings.';
            break;
          case 'no-speech':
            // Natural silence: not a critical error, simply stop
            errorMessage = 'No speech detected. Please speak into your microphone.';
            break;
          case 'audio-capture':
            errorMessage = 'No microphone was found. Please ensure a microphone is connected.';
            break;
          case 'network':
            errorMessage = 'Network connection error during speech recognition.';
            break;
          case 'aborted':
            // Stopped manually by user, do not surface as error
            return;
          default:
            errorMessage = `Voice recognition error: ${event.error}`;
        }

        setError(errorMessage);
        callbacksRef.current.onError?.(errorMessage);
      };

      recognition.onend = () => {
        isStartingRef.current = false;
        isStoppingRef.current = false;
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
        callbacksRef.current.onEnd?.();
      };

      recognition.start();
    } catch (err: unknown) {
      isStartingRef.current = false;
      isStoppingRef.current = false;
      setIsListening(false);
      recognitionRef.current = null;
      const rawError = err instanceof Error ? err.message : String(err);
      const msg = `Unable to start speech recognition: ${rawError}`;
      setError(msg);
      callbacksRef.current.onError?.(msg);
    }
  }, [isListening]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const setLanguage = useCallback((newLang: SpeechLanguage) => {
    setLanguageState(newLang);
    languageRef.current = newLang;
    try {
      localStorage.setItem(INPUT_LANG_STORAGE_KEY, newLang);
    } catch {
      // Safe fallback
    }
    // If listening currently, restart with new language
    if (recognitionRef.current) {
      try {
        recognitionRef.current.lang = newLang;
      } catch {
        // If changing dynamically is not allowed by browser, stop
        stopListening();
      }
    }
  }, [stopListening]);

  return {
    isListening,
    transcript,
    interimTranscript,
    isSupported,
    language,
    error,
    startListening,
    stopListening,
    toggleListening,
    setLanguage,
    clearTranscript,
    clearError,
  };
}
