'use client';

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';

export interface UseTextToSpeechOptions {
  defaultRate?: number;
  defaultPitch?: number;
  defaultVolume?: number;
}

export interface UseTextToSpeechReturn {
  isSpeaking: boolean;
  isPaused: boolean;
  currentMessageId: string | null;
  voices: SpeechSynthesisVoice[];
  selectedVoice: SpeechSynthesisVoice | null;
  isIndianVoice: boolean;
  rate: number;
  pitch: number;
  volume: number;
  isSupported: boolean;
  speak: (text: string, messageId?: string) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  replay: (text: string, messageId?: string) => void;
  setVoice: (voice: SpeechSynthesisVoice) => void;
  setRate: (rate: number) => void;
  setPitch: (pitch: number) => void;
  setVolume: (volume: number) => void;
}

export const VOICE_STORAGE_KEY = 'gemini_chat_voice_output_name';
export const SPEED_STORAGE_KEY = 'gemini_chat_voice_speed';

/**
 * Cleans markdown formatting so speech reads naturally rather than verbalizing symbols.
 */
export function cleanMarkdownForSpeech(markdown: string): string {
  let text = markdown;
  // Replace code blocks with brief spoken notification
  text = text.replace(/```[\s\S]*?```/g, 'Code snippet omitted.');
  // Replace inline code
  text = text.replace(/`([^`]+)`/g, '$1');
  // Remove images
  text = text.replace(/!\[.*?\]\(.*?\)/g, '');
  // Remove links, keep anchor text
  text = text.replace(/\[(.*?)\]\(.*?\)/g, '$1');
  // Remove markdown headers (#, ##, ###)
  text = text.replace(/^#{1,6}\s+/gm, '');
  // Remove bold, italic, and strikethrough markers
  text = text.replace(/(\*\*|__)(.*?)\1/g, '$2');
  text = text.replace(/(\*|_)(.*?)\1/g, '$2');
  text = text.replace(/~~(.*?)~~/g, '$1');
  // Remove markdown table divider rows (e.g. |---|---|)
  text = text.replace(/^\s*\|?[-:| ]+\|?\s*$/gm, '');
  // Replace remaining table column separators (|) with pauses/commas
  text = text.replace(/\|/g, ', ');
  // Remove blockquotes
  text = text.replace(/^\s*>\s+/gm, '');
  // Remove bullet points and lists
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');
  // Remove HTML tags
  text = text.replace(/<[^>]+>/g, '');
  // Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

/**
 * Prioritizes English India (en-IN) voices.
 * If unavailable, falls back to standard English or system default,
 * while accurately maintaining the actual voice name and language.
 */
export function findBestVoice(availableVoices: SpeechSynthesisVoice[]): {
  voice: SpeechSynthesisVoice | null;
  isIndianVoice: boolean;
} {
  if (availableVoices.length === 0) {
    return { voice: null, isIndianVoice: false };
  }

  // 1. Look for English India (en-IN) voice
  const enInVoice = availableVoices.find((v) => {
    const lang = v.lang.replace('_', '-').toLowerCase();
    return lang === 'en-in' || lang.startsWith('en-in');
  });

  if (enInVoice) {
    return { voice: enInVoice, isIndianVoice: true };
  }

  // 2. Fallback: English voice (en-US, en-GB, etc.)
  const englishFallback = availableVoices.find((v) => {
    const lang = v.lang.replace('_', '-').toLowerCase();
    return lang.startsWith('en');
  });

  if (englishFallback) {
    return { voice: englishFallback, isIndianVoice: false };
  }

  // 3. Fallback: default voice
  const defaultVoice = availableVoices.find((v) => v.default) || availableVoices[0] || null;
  return { voice: defaultVoice, isIndianVoice: false };
}

function subscribe() {
  return () => {};
}

function subscribeRate(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('speech-rate-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('speech-rate-change', callback);
  };
}

function getRateSnapshot(): number {
  if (typeof window === 'undefined') return 0.95;
  const saved = localStorage.getItem(SPEED_STORAGE_KEY);
  if (saved) {
    const parsed = parseFloat(saved);
    if (!isNaN(parsed) && parsed >= 0.7 && parsed <= 1.2) return parsed;
  }
  return 0.95;
}

function getRateServerSnapshot(): number {
  return 0.95;
}

function getSupportedSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

function getServerSupportedSnapshot(): boolean {
  return false;
}

export function useTextToSpeech({
  defaultRate = 0.95,
  defaultPitch = 1.0,
  defaultVolume = 1.0,
}: UseTextToSpeechOptions = {}): UseTextToSpeechReturn {
  const isSupported = useSyncExternalStore(
    subscribe,
    getSupportedSnapshot,
    getServerSupportedSnapshot
  );

  const rateSnapshot = useSyncExternalStore(
    subscribeRate,
    getRateSnapshot,
    getRateServerSnapshot
  );
  const rate = rateSnapshot || defaultRate;

  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [currentMessageId, setCurrentMessageId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [isIndianVoice, setIsIndianVoice] = useState<boolean>(false);

  const [pitch, setPitchState] = useState<number>(defaultPitch);
  const [volume, setVolumeState] = useState<number>(defaultVolume);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const currentTextRef = useRef<string>('');
  const currentMsgIdRef = useRef<string | null>(null);

  // Load available voices and listen for voiceschanged event
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const synth = window.speechSynthesis;

    const updateVoices = () => {
      const allVoices = synth.getVoices();
      if (allVoices.length > 0) {
        setVoices(allVoices);

        let savedName: string | null = null;
        try {
          savedName = localStorage.getItem(VOICE_STORAGE_KEY);
        } catch {}

        setSelectedVoice((current) => {
          if (current && allVoices.some((v) => v.name === current.name)) {
            return current;
          }
          if (savedName) {
            const foundSaved = allVoices.find((v) => v.name === savedName);
            if (foundSaved) {
              const lang = foundSaved.lang.replace('_', '-').toLowerCase();
              setIsIndianVoice(lang === 'en-in' || lang.startsWith('en-in'));
              return foundSaved;
            }
          }
          const { voice, isIndianVoice: isIndian } = findBestVoice(allVoices);
          setIsIndianVoice(isIndian);
          return voice;
        });
      }
    };

    updateVoices();

    if (synth.onvoiceschanged !== undefined) {
      synth.onvoiceschanged = updateVoices;
    }
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', updateVoices);
    };
  }, []);

  // Cancel previous speech and clean up on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setIsPaused(false);
    setCurrentMessageId(null);
    currentMsgIdRef.current = null;
    currentTextRef.current = '';
    utteranceRef.current = null;
  }, []);

  const pause = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, []);

  const resume = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, []);

  const speak = useCallback(
    (rawText: string, messageId?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      const cleanedText = cleanMarkdownForSpeech(rawText);
      if (!cleanedText) return;

      const synth = window.speechSynthesis;

      // Cancel previous speech before starting new speech (Requirement 12)
      synth.cancel();

      currentTextRef.current = rawText;
      currentMsgIdRef.current = messageId || null;
      setCurrentMessageId(messageId || null);

      const utterance = new SpeechSynthesisUtterance(cleanedText);
      utteranceRef.current = utterance;

      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = volume;

      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsPaused(false);
      };

      utterance.onpause = () => {
        setIsPaused(true);
      };

      utterance.onresume = () => {
        setIsPaused(false);
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setCurrentMessageId(null);
        currentMsgIdRef.current = null;
        utteranceRef.current = null;
      };

      utterance.onerror = (event) => {
        // Interrupted or canceled occur naturally when stopping or restarting speech
        if (event.error !== 'interrupted' && event.error !== 'canceled') {
          console.warn('SpeechSynthesis warning:', event.error);
        }
        setIsSpeaking(false);
        setIsPaused(false);
        setCurrentMessageId(null);
        currentMsgIdRef.current = null;
        utteranceRef.current = null;
      };

      synth.speak(utterance);
    },
    [selectedVoice, rate, pitch, volume]
  );

  const replay = useCallback(
    (rawText: string, messageId?: string) => {
      stop();
      speak(rawText, messageId);
    },
    [stop, speak]
  );

  const setVoice = useCallback((voice: SpeechSynthesisVoice) => {
    setSelectedVoice(voice);
    const lang = voice.lang.replace('_', '-').toLowerCase();
    setIsIndianVoice(lang === 'en-in' || lang.startsWith('en-in'));
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, voice.name);
    } catch {}
  }, []);

  const setRate = useCallback((newRate: number) => {
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(newRate));
    } catch {}
    window.dispatchEvent(new Event('speech-rate-change'));
  }, []);

  const setPitch = useCallback((newPitch: number) => {
    setPitchState(newPitch);
  }, []);

  const setVolume = useCallback((newVolume: number) => {
    setVolumeState(newVolume);
  }, []);

  return {
    isSpeaking,
    isPaused,
    currentMessageId,
    voices,
    selectedVoice,
    isIndianVoice,
    rate,
    pitch,
    volume,
    isSupported,
    speak,
    pause,
    resume,
    stop,
    replay,
    setVoice,
    setRate,
    setPitch,
    setVolume,
  };
}
