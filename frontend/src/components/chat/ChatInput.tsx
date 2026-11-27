'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import NextImage from 'next/image';
import {
  Languages,
  AudioLines,
  Check,
  FileCode2,
  FileText,
  FolderCode,
  Image as ImageIcon,
  Paperclip,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSpeechRecognition, SpeechLanguage } from '@/hooks/useSpeechRecognition';
import { AiModelInfo, AiProvider, CodebaseProject } from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { ModelSelector } from './ModelSelector';

// ----------------------------------------------------------------------
// Transition Physics
// ----------------------------------------------------------------------
const SPRING_TRANSITION =
  'max-width 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), height 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease';
const SMOOTH_HEIGHT_TRANSITION =
  'max-width 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), height 0.15s ease-out, border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease';

const COLLAPSED_HEIGHT = 48;
const MIN_TEXTAREA_HEIGHT = 64;
const MAX_TEXTAREA_HEIGHT = 160;
const TOOLBAR_PADDING_HEIGHT = 48;
const MAX_ATTACHMENTS = 6;
const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per image
const MAX_PDF_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per PDF
const MAX_TEXT_FILE_BYTES = 512 * 1024; // 512 KB per code/text file

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_TEXT_EXTS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.cs',
  '.go',
  '.rs',
  '.rb',
  '.php',
  '.sql',
  '.css',
  '.scss',
  '.html',
  '.htm',
  '.sh',
  '.zsh',
  '.log',
  '.svg',
]);

const ALLOWED_TEXT_ACCEPT =
  '.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yaml,.yml,.js,.jsx,.ts,.tsx,.mjs,.cjs,.py,.java,.c,.cpp,.h,.cs,.go,.rs,.rb,.php,.sql,.css,.scss,.html,.htm,.sh,.zsh,.log,.svg';
const ALL_SUPPORTED_ACCEPT =
  `image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,.pdf,application/pdf,${ALLOWED_TEXT_ACCEPT}`;

type UploadFilterKind = 'jpeg' | 'png' | 'webp' | 'pdf' | 'code' | 'all';

interface UploadTypeOption {
  kind: UploadFilterKind;
  label: string;
  subtitle: string;
  accept: string;
}

const UPLOAD_TYPE_OPTIONS: UploadTypeOption[] = [
  {
    kind: 'jpeg',
    label: 'JPEG Image',
    subtitle: '.jpg, .jpeg',
    accept: '.jpg,.jpeg,image/jpeg',
  },
  {
    kind: 'png',
    label: 'PNG Image',
    subtitle: '.png',
    accept: '.png,image/png',
  },
  {
    kind: 'webp',
    label: 'WEBP Image',
    subtitle: '.webp',
    accept: '.webp,image/webp',
  },
  {
    kind: 'pdf',
    label: 'PDF Document',
    subtitle: '.pdf',
    accept: '.pdf,application/pdf',
  },
  {
    kind: 'code',
    label: 'Code / Text File',
    subtitle: '.txt, .md, .json, .js, .py',
    accept: ALLOWED_TEXT_ACCEPT,
  },
  {
    kind: 'all',
    label: 'All Supported Files',
    subtitle: 'Images, PDF & code',
    accept: ALL_SUPPORTED_ACCEPT,
  },
];

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

// ----------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------
interface AttachmentItem {
  id: string;
  file: File;
  kind: 'image' | 'code' | 'document';
  url?: string;
  name: string;
  width?: number;
  height?: number;
}

interface ChatInputProps {
  onSendMessage: (content: string, attachments?: File[]) => void;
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
  // Codebase Intelligence Project Selector Props
  codebaseProjects?: CodebaseProject[];
  selectedCodebaseProjectId?: string | null;
  activeConversationId?: string | null;
  onSelectCodebaseProject?: (projectId: string | null) => void;
}

// ----------------------------------------------------------------------
// Inline Spring Sub-components
// ----------------------------------------------------------------------
function MorphingText({ text }: { text: string }) {
  const [width, setWidth] = useState<number | 'auto'>('auto');
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (spanRef.current) {
        setWidth(spanRef.current.offsetWidth);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [text]);

  return (
    <span
      className="relative inline-flex items-center justify-center overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]"
      style={{ width }}
    >
      <span ref={spanRef} className="invisible whitespace-nowrap px-0.5">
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

function ArrowUpIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 12V2M7 2L2.5 6.5M7 2L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="5" y="1" width="4" height="7" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2.75 6.5V7a4.25 4.25 0 0 0 8.5 0v-.5M7 11.25V13"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 2.5V11.5M2.5 7H11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="9" height="9" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ModeBarsIcon({ mode }: { mode: ChatMode }) {
  const isAgent = mode === 'agent';
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.5" y="8" width="2.5" height="4.5" rx="1" fill="currentColor" opacity={1} />
      <rect
        x="5.75"
        y="5"
        width="2.5"
        height="7.5"
        rx="1"
        fill="currentColor"
        className="transition-opacity duration-300"
        opacity={isAgent ? 1 : 0.35}
      />
      <rect
        x="10"
        y="2"
        width="2.5"
        height="10.5"
        rx="1"
        fill="currentColor"
        className="transition-opacity duration-300"
        opacity={isAgent ? 1 : 0.35}
      />
    </svg>
  );
}

// ----------------------------------------------------------------------
// Attachment Thumbnail
// ----------------------------------------------------------------------
function AttachmentThumb({
  attachment,
  index,
  onRemove,
  onOpen,
  registerRef,
}: {
  attachment: AttachmentItem;
  index: number;
  onRemove: (id: string) => void;
  onOpen: (attachment: AttachmentItem, rect: DOMRect) => void;
  registerRef: (id: string, el: HTMLButtonElement | null) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  if (attachment.kind !== 'image') {
    return (
      <div
        style={{ animationDelay: `${index * 35}ms` }}
        className="yindra-thumb-in group relative h-12 max-w-[160px] shrink-0 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 pr-6 text-xs text-[var(--text-primary)] shadow-[var(--shadow-xs)]"
      >
        {attachment.kind === 'code' ? (
          <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-primary)] flex-shrink-0" />
        ) : (
          <FileText className="w-3.5 h-3.5 text-[var(--accent-primary)] flex-shrink-0" />
        )}
        <span className="truncate font-mono text-[11px]">{attachment.name}</span>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(attachment.id);
          }}
          aria-label={`Remove ${attachment.name}`}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex size-4 items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
        >
          <CloseIcon />
        </button>
      </div>
    );
  }

  return (
    <button
      ref={(el) => {
        btnRef.current = el;
        registerRef(attachment.id, el);
      }}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (btnRef.current && attachment.url) {
          onOpen(attachment, btnRef.current.getBoundingClientRect());
        }
      }}
      style={{ animationDelay: `${index * 35}ms` }}
      className={cn(
        'yindra-thumb-in group relative size-12 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] outline-none cursor-pointer',
        'transition-transform duration-200 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:scale-[1.04] active:scale-[0.96]'
      )}
      aria-label={`Open preview of ${attachment.name}`}
    >
      {attachment.url && (
        <NextImage
          src={attachment.url}
          alt={attachment.name}
          fill
          unoptimized
          sizes="48px"
          className="object-cover"
          draggable={false}
        />
      )}
      <span
        className={cn(
          'absolute inset-0 flex items-start justify-end bg-black/0 transition-colors duration-200',
          isHovered && 'bg-black/25'
        )}
      >
        <span
          role="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(attachment.id);
          }}
          className={cn(
            'm-1 flex size-4 items-center justify-center rounded-full bg-[var(--bg-primary)]/95 text-[var(--text-secondary)] shadow-[var(--shadow-xs)] transition-all duration-200 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:text-[var(--text-primary)] hover:scale-110',
            isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-50 pointer-events-none'
          )}
          aria-label={`Remove ${attachment.name}`}
        >
          <CloseIcon />
        </span>
      </span>
    </button>
  );
}

// ----------------------------------------------------------------------
// Shared-Element Gallery Modal
// ----------------------------------------------------------------------
function AttachmentGalleryModal({
  attachment,
  originRect,
  onClose,
}: {
  attachment: AttachmentItem;
  originRect: DOMRect;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<'opening' | 'open' | 'closing'>('opening');
  const [targetRect, setTargetRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    radius: number;
  } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const maxW = Math.min(window.innerWidth * 0.86, 560);
      const maxH = Math.min(window.innerHeight * 0.78, 720);

      const naturalW = attachment.width || 800;
      const naturalH = attachment.height || 600;
      const scale = Math.min(maxW / naturalW, maxH / naturalH, 1.6);

      const width = naturalW * scale;
      const height = naturalH * scale;

      setTargetRect({
        top: (window.innerHeight - height) / 2,
        left: (window.innerWidth - width) / 2,
        width,
        height,
        radius: 20,
      });

      requestAnimationFrame(() => setPhase('open'));
    });

    return () => cancelAnimationFrame(raf);
  }, [attachment]);

  const handleClose = useCallback(() => setPhase('closing'), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [handleClose]);

  const isOpen = phase === 'open';
  const isClosing = phase === 'closing';

  const geometry =
    isOpen && targetRect
      ? targetRect
      : {
        top: originRect.top,
        left: originRect.left,
        width: originRect.width,
        height: originRect.height,
        radius: 12,
      };

  const animEasing = isClosing ? 'ease-out' : 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
  const animDur = isClosing ? '0.3s' : '0.45s';
  const flipTransition = `top ${animDur} ${animEasing}, left ${animDur} ${animEasing}, width ${animDur} ${animEasing}, height ${animDur} ${animEasing}, border-radius ${animDur} ${animEasing}`;

  return (
    <div className="fixed inset-0 z-[100]" onClick={handleClose} role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-[var(--bg-primary)]/75 backdrop-blur-md transition-opacity duration-300"
        style={{ opacity: isOpen ? 1 : 0 }}
      />
      <div
        style={{
          position: 'fixed',
          top: geometry.top,
          left: geometry.left,
          width: geometry.width,
          height: geometry.height,
          borderRadius: geometry.radius,
          transition: flipTransition,
          overflow: 'hidden',
          boxShadow: isOpen ? '0 24px 60px -12px rgb(0 0 0 / 0.35)' : '0 0px 0px 0px rgb(0 0 0 / 0)',
        }}
        className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
        onTransitionEnd={() => {
          if (phase === 'closing') onClose();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {attachment.url && (
          <NextImage
            src={attachment.url}
            alt={attachment.name}
            fill
            unoptimized
            sizes="90vw"
            className="object-contain"
            draggable={false}
          />
        )}
      </div>

      <button
        type="button"
        onClick={handleClose}
        aria-label="Close attachment preview"
        style={{ opacity: isOpen ? 1 : 0, transform: isOpen ? 'scale(1)' : 'scale(0.7)' }}
        className={cn(
          'fixed right-4 top-4 flex size-9 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shadow-[var(--shadow-md)]',
          'transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:text-[var(--text-primary)] cursor-pointer',
          !isOpen && 'pointer-events-none'
        )}
      >
        <span className="scale-150">
          <CloseIcon />
        </span>
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------
// Main ChatInput Component
// ----------------------------------------------------------------------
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
  codebaseProjects = [],
  selectedCodebaseProjectId = null,
  activeConversationId = null,
  onSelectCodebaseProject,
}: ChatInputProps) {
  const [content, setContent] = useState('');
  const [isFocusedExpanded, setIsFocusedExpanded] = useState(false);
  const [isSmoothResize, setIsSmoothResize] = useState(false);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [isUploadMenuOpen, setIsUploadMenuOpen] = useState<boolean>(false);
  const [isCodebaseMenuOpen, setIsCodebaseMenuOpen] = useState<boolean>(false);
  const [activeAttachment, setActiveAttachment] = useState<{
    attachment: AttachmentItem;
    rect: DOMRect;
  } | null>(null);

  const [audioData, setAudioData] = useState<number[]>(new Array(5).fill(0));
  const [textareaHeight, setTextareaHeight] = useState(MIN_TEXTAREA_HEIGHT);
  const [containerHeight, setContainerHeight] = useState(MIN_TEXTAREA_HEIGHT + TOOLBAR_PADDING_HEIGHT);
  const [isScrolling, setIsScrolling] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const internalContainerRef = useRef<HTMLDivElement>(null);
  const topFadeRef = useRef<HTMLDivElement>(null);
  const bottomFadeRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadMenuRef = useRef<HTMLDivElement>(null);
  const codebaseMenuRef = useRef<HTMLDivElement>(null);
  const activeUploadFilterRef = useRef<UploadFilterKind>('all');
  const thumbRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const attachmentsRef = useRef<AttachmentItem[]>([]);

  const preSpeechContentRef = useRef<string>('');
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const demoWaveIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const stopVisualizerAudio = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (demoWaveIntervalRef.current) {
      window.clearInterval(demoWaveIntervalRef.current);
      demoWaveIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => { });
      audioContextRef.current = null;
    }
    setAudioData(new Array(5).fill(0));
  }, []);

  // Speech recognition integration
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
      setIsSmoothResize(true);
      const prefix = preSpeechContentRef.current ? `${preSpeechContentRef.current.trim()} ` : '';
      setContent(`${prefix}${transcriptText}`);
    },
    onEnd: () => {
      preSpeechContentRef.current = '';
      stopVisualizerAudio();
    },
  });

  useEffect(() => {
    if (speechLanguage && speechLanguage !== language) {
      setLanguage(speechLanguage);
    }
  }, [speechLanguage, language, setLanguage]);

  const hasAttachments = attachments.length > 0;
  const hasValue = content.trim() !== '' || hasAttachments;
  const expanded = isFocusedExpanded || hasValue || isListening || isLoading;
  const isInputDisabled = disabled || isLoading;

  const updateFades = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (topFadeRef.current) {
      topFadeRef.current.style.opacity = Math.min(scrollTop / 20, 1).toString();
    }
    if (bottomFadeRef.current) {
      const bottomScroll = scrollHeight - clientHeight - scrollTop;
      bottomFadeRef.current.style.opacity = Math.min(Math.max(bottomScroll - 16, 0) / 10, 1).toString();
    }
  }, []);

  useEffect(() => {
    if (isFocusedExpanded && !isListening && !isLoading) {
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const len = textareaRef.current.value.length;
          textareaRef.current.setSelectionRange(len, len);
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isFocusedExpanded, isListening, isLoading]);

  // Dynamically size textarea lines without triggers on attachment changes
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const raf = requestAnimationFrame(() => {
      const currentHeight = el.style.height;
      el.style.transition = 'none';
      el.style.height = '0px';
      const scrollHeight = el.scrollHeight;
      el.style.height = currentHeight;
      void el.offsetHeight;
      el.style.transition = '';

      const newHeight = Math.max(MIN_TEXTAREA_HEIGHT, Math.min(scrollHeight, MAX_TEXTAREA_HEIGHT));
      el.style.height = `${newHeight}px`;

      setTextareaHeight(newHeight);
      setContainerHeight(Math.max(MIN_TEXTAREA_HEIGHT + TOOLBAR_PADDING_HEIGHT, newHeight + TOOLBAR_PADDING_HEIGHT));
      setIsScrolling(scrollHeight > MAX_TEXTAREA_HEIGHT);
      updateFades();
    });

    return () => cancelAnimationFrame(raf);
  }, [content, expanded, updateFades]);

  useEffect(() => {
    if (isListening && textareaRef.current) {
      textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
    }
  }, [content, isListening]);

  useEffect(() => {
    if (speechError) {
      const timer = setTimeout(() => {
        clearSpeechError();
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [speechError, clearSpeechError]);

  useEffect(() => {
    if (attachmentNotice) {
      const timer = setTimeout(() => setAttachmentNotice(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [attachmentNotice]);

  useEffect(() => {
    return () => {
      stopVisualizerAudio();
      attachmentsRef.current.forEach((a) => {
        if (a.url) URL.revokeObjectURL(a.url);
      });
    };
  }, [stopVisualizerAudio]);

  const startVisualizerAudio = useCallback(async () => {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          const source = audioCtx.createMediaStreamSource(stream);
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateVisualizer = () => {
            analyser.getByteFrequencyData(dataArray);
            const bands = new Array(5).fill(0);
            const step = Math.max(1, Math.floor(dataArray.length / 5));
            for (let i = 0; i < 5; i++) {
              let sum = 0;
              for (let j = 0; j < step; j++) {
                sum += dataArray[i * step + j] || 0;
              }
              bands[i] = Math.min(1, sum / step / 200);
            }
            setAudioData(bands);
            rafRef.current = requestAnimationFrame(updateVisualizer);
          };
          updateVisualizer();
          return;
        }
      }
    } catch {
      // Fall back smoothly when audio stream is unavailable for visualizer
    }

    demoWaveIntervalRef.current = window.setInterval(() => {
      setAudioData(Array.from({ length: 5 }, (_, idx) => 0.25 + ((idx * 19 + Date.now() / 120) % 7) * 0.1));
    }, 110);
  }, []);

  const handleToggleVoice = useCallback(() => {
    if (isListening) {
      stopListening();
      stopVisualizerAudio();
    } else {
      setIsSmoothResize(false);
      setIsFocusedExpanded(true);
      onStartVoiceInput?.();
      preSpeechContentRef.current = content;
      startListening();
      void startVisualizerAudio();
    }
  }, [isListening, content, startListening, stopListening, onStartVoiceInput, startVisualizerAudio, stopVisualizerAudio]);

  const handleToggleLanguage = useCallback(() => {
    const nextLang = language === 'en-IN' ? 'hi-IN' : 'en-IN';
    setLanguage(nextLang);
    onChangeSpeechLanguage?.(nextLang);
  }, [language, setLanguage, onChangeSpeechLanguage]);

  const activeModelMeta =
    models.find((m) => m.provider === selectedProvider && m.model === selectedModel) ||
    models.find((m) => m.provider === selectedProvider);
  const selectedModelSupportsVision = activeModelMeta?.capabilities
    ? activeModelMeta.capabilities.supportsVision
    : !(selectedProvider === 'groq' || /^g[ae]mma3:1b/i.test(selectedModel));

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLoading) return;
    if (isListening) {
      stopListening();
      stopVisualizerAudio();
    }

    const hasImageAttachment = attachments.some((item) => item.kind === 'image');
    if (hasImageAttachment && !selectedModelSupportsVision) {
      setAttachmentNotice(
        'This model does not support image analysis. Please select a vision-capable model.'
      );
      return;
    }

    const trimmedPrompt = content.trim();
    if (!trimmedPrompt && attachments.length === 0) return;
    if (disabled) return;

    const composed =
      trimmedPrompt ||
      (hasImageAttachment
        ? 'Please analyze the attached image(s).'
        : 'Please analyze the attached file(s).');

    const filesToSend = attachments.map((item) => item.file);

    setIsSmoothResize(false);
    onSendMessage(composed, filesToSend.length > 0 ? filesToSend : undefined);
    setContent('');
    setAttachmentNotice(null);
    preSpeechContentRef.current = '';
    attachments.forEach((a) => {
      if (a.url) URL.revokeObjectURL(a.url);
    });
    setAttachments([]);
    setIsFocusedExpanded(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === 'Escape' && content.trim() === '' && !hasAttachments && !isListening) {
      setIsSmoothResize(false);
      setIsFocusedExpanded(false);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (internalContainerRef.current && internalContainerRef.current.contains(e.relatedTarget as Node)) {
      return;
    }
    setIsUploadMenuOpen(false);
    if (content.trim() === '' && !hasAttachments && !isListening && !isLoading) {
      setIsSmoothResize(false);
      setIsFocusedExpanded(false);
    }
  };

  useEffect(() => {
    if (!isUploadMenuOpen && !isCodebaseMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (isUploadMenuOpen && uploadMenuRef.current && !uploadMenuRef.current.contains(e.target as Node)) {
        setIsUploadMenuOpen(false);
      }
      if (
        isCodebaseMenuOpen &&
        codebaseMenuRef.current &&
        !codebaseMenuRef.current.contains(e.target as Node)
      ) {
        setIsCodebaseMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsUploadMenuOpen(false);
        setIsCodebaseMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isUploadMenuOpen, isCodebaseMenuOpen]);

  const expand = () => {
    if (disabled) return;
    setIsSmoothResize(false);
    setIsFocusedExpanded(true);
  };

  const toggleUploadMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isInputDisabled || attachments.length >= MAX_ATTACHMENTS) return;
    setIsUploadMenuOpen((prev) => !prev);
  };

  const handleSelectUploadType = (option: UploadTypeOption) => {
    setIsUploadMenuOpen(false);
    activeUploadFilterRef.current = option.kind;
    if (fileInputRef.current) {
      fileInputRef.current.accept = option.accept;
      fileInputRef.current.click();
    }
  };

  const handleFilesChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const room = Math.max(0, MAX_ATTACHMENTS - attachments.length);
    if (room === 0) {
      setAttachmentNotice(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
      return;
    }
    if (files.length > room) {
      setAttachmentNotice(`Only the first ${room} file(s) were added (max ${MAX_ATTACHMENTS} per message).`);
    }
    const accepted = files.slice(0, room);

    if (!expanded) {
      setIsSmoothResize(false);
      setIsFocusedExpanded(true);
    } else {
      setIsSmoothResize(true);
    }

    const selectedFilter = activeUploadFilterRef.current;

    for (const file of accepted) {
      const id = `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`;
      const ext = getFileExtension(file.name);
      const mime = (file.type || '').toLowerCase();

      if (file.size <= 0) {
        setAttachmentNotice(`"${file.name}" is empty. Please upload a valid non-empty file.`);
        continue;
      }

      // Enforce user's chosen upload file type when a specific format was selected in the + menu
      if (selectedFilter === 'jpeg' && ext !== '.jpg' && ext !== '.jpeg' && mime !== 'image/jpeg') {
        setAttachmentNotice(`Please select a valid JPEG (.jpg or .jpeg) image instead of "${file.name}".`);
        continue;
      }
      if (selectedFilter === 'png' && ext !== '.png' && mime !== 'image/png') {
        setAttachmentNotice(`Please select a valid PNG (.png) image instead of "${file.name}".`);
        continue;
      }
      if (selectedFilter === 'webp' && ext !== '.webp' && mime !== 'image/webp') {
        setAttachmentNotice(`Please select a valid WEBP (.webp) image instead of "${file.name}".`);
        continue;
      }
      if (selectedFilter === 'pdf' && ext !== '.pdf' && mime !== 'application/pdf') {
        setAttachmentNotice(`Please select a valid PDF (.pdf) file instead of "${file.name}".`);
        continue;
      }
      if (
        selectedFilter === 'code' &&
        !ALLOWED_TEXT_EXTS.has(ext) &&
        !mime.startsWith('text/') &&
        mime !== 'application/json' &&
        mime !== 'application/xml'
      ) {
        setAttachmentNotice(`"${file.name}" is not a supported code or text file.`);
        continue;
      }

      const isAllowedImage =
        (mime !== '' && ALLOWED_IMAGE_MIMES.has(mime)) ||
        (mime === '' && ALLOWED_IMAGE_EXTS.has(ext));
      const isAnyRasterImageAttempt =
        (mime.startsWith('image/') && mime !== 'image/svg+xml') ||
        ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.heic', '.tiff'].includes(ext);

      if (isAnyRasterImageAttempt && !ALLOWED_IMAGE_EXTS.has(ext) && !ALLOWED_IMAGE_MIMES.has(mime)) {
        setAttachmentNotice('Please upload a valid PNG, JPG, JPEG or WEBP image.');
        continue;
      }

      if (isAllowedImage || (isAnyRasterImageAttempt && ALLOWED_IMAGE_EXTS.has(ext))) {
        if (file.size > MAX_IMAGE_FILE_BYTES) {
          setAttachmentNotice(`Image "${file.name}" exceeds the 10 MB size limit.`);
          continue;
        }
        const url = URL.createObjectURL(file);
        await new Promise<void>((resolve) => {
          const img = new window.Image();
          img.onload = () => {
            setAttachments((prev) => [
              ...prev,
              {
                id,
                file,
                kind: 'image',
                url,
                name: file.name,
                width: img.naturalWidth || 800,
                height: img.naturalHeight || 600,
              },
            ]);
            if (!selectedModelSupportsVision) {
              setAttachmentNotice(
                'This model does not support image analysis. Please select a vision-capable model.'
              );
            }
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            setAttachmentNotice('Please upload a valid PNG, JPG, JPEG or WEBP image.');
            resolve();
          };
          img.src = url;
        });
      } else if (ext === '.pdf' || mime === 'application/pdf') {
        if (file.size > MAX_PDF_FILE_BYTES) {
          setAttachmentNotice(`PDF "${file.name}" exceeds the 10 MB limit.`);
          continue;
        }
        setAttachments((prev) => [...prev, { id, file, kind: 'document', name: file.name }]);
      } else if (
        ALLOWED_TEXT_EXTS.has(ext) ||
        mime.startsWith('text/') ||
        mime === 'application/json' ||
        mime === 'application/xml'
      ) {
        if (file.size > MAX_TEXT_FILE_BYTES) {
          setAttachmentNotice(`"${file.name}" exceeds the 512 KB text file limit.`);
          continue;
        }
        const kind: 'code' | 'document' = ['.txt', '.md', '.markdown', '.csv', '.tsv', '.log'].includes(ext)
          ? 'document'
          : 'code';
        setAttachments((prev) => [...prev, { id, file, kind, name: file.name }]);
      } else {
        setAttachmentNotice(
          `Unsupported file "${file.name}". Please upload PNG, JPG, JPEG or WEBP images, or supported text, code, or PDF files.`
        );
      }
    }
  };

  const removeAttachment = (id: string) => {
    setIsSmoothResize(true);
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.url) URL.revokeObjectURL(target.url);
      return prev.filter((a) => a.id !== id);
    });
    thumbRefs.current.delete(id);
  };

  // Morphing circular action button states
  const showStop = isLoading || isListening;
  const showArrow = hasValue && !showStop;
  const showMic = !hasValue && !showStop;

  const onActionButtonClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isLoading) {
      onStopGeneration?.();
    } else if (isListening) {
      stopListening();
      stopVisualizerAudio();
    } else if (hasValue) {
      handleSubmit();
    } else {
      handleToggleVoice();
    }
  };

  return (
    <>
      <div className="max-w-3xl mx-auto w-full px-3 sm:px-4 pb-3 flex flex-col items-center">
        {/* Notices */}
        {(speechError || attachmentNotice) && (
          <div className="mb-2 w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] text-xs text-[var(--danger)] transition-colors">
            <span className="flex-1 leading-relaxed">{speechError || attachmentNotice}</span>
            <button
              type="button"
              onClick={() => {
                clearSpeechError();
                setAttachmentNotice(null);
              }}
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
              onClick={handleToggleVoice}
              className="ml-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer font-medium"
            >
              Stop
            </button>
          </div>
        )}

        {/* Outer Spring Scaling Wrapper */}
        <div
          ref={internalContainerRef}
          onBlur={handleBlur}
          className="relative flex flex-col w-full"
          style={{
            maxWidth: expanded ? 768 : 420,
            transition: isSmoothResize
              ? 'max-width 0.15s ease-out'
              : 'max-width 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ALL_SUPPORTED_ACCEPT}
            multiple
            onChange={handleFilesChosen}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />

          {/* Independent Attachment Tray (Slides up from behind composer) */}
          <div
            aria-hidden={!hasAttachments}
            style={{
              height: hasAttachments && expanded ? 68 : 0,
              transition: isSmoothResize
                ? 'height 0.15s ease-out'
                : 'height 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
            }}
            className="w-full relative z-0 overflow-hidden"
          >
            <div
              style={{
                position: 'absolute',
                bottom: -8,
                left: 20,
                right: 20,
                height: 68,
                transform: hasAttachments && expanded ? 'translateY(0)' : 'translateY(100%)',
                opacity: hasAttachments && expanded ? 1 : 0,
                transition: isSmoothResize
                  ? 'transform 0.15s ease-out, opacity 0.15s ease-out'
                  : 'transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.3s ease-out',
              }}
              className="glass-surface-subtle border-b-0 rounded-t-[20px] px-3 pt-2.5 pb-1.5 flex items-start gap-2 overflow-x-auto prompt-scrollbar"
            >
              {attachments.map((attachment, index) => (
                <AttachmentThumb
                  key={attachment.id}
                  attachment={attachment}
                  index={index}
                  onRemove={removeAttachment}
                  onOpen={(a, rect) => setActiveAttachment({ attachment: a, rect })}
                  registerRef={(id, el) => thumbRefs.current.set(id, el)}
                />
              ))}
            </div>
          </div>

          {/* Main Spring Composer Card */}
          <form
            onSubmit={handleSubmit}
            onMouseDown={(e) => {
              const isTextarea = e.target === textareaRef.current;
              if (expanded && !isTextarea && !isListening && !isLoading) {
                e.preventDefault();
                textareaRef.current?.focus();
              }
            }}
            style={{
              borderRadius: 26,
              height: expanded ? containerHeight : COLLAPSED_HEIGHT,
              transition: isSmoothResize ? SMOOTH_HEIGHT_TRANSITION : SPRING_TRANSITION,
              overflow: expanded ? 'visible' : 'hidden',
            }}
            className={cn(
              'relative w-full z-10 transition-[background-color,box-shadow,border-color] duration-200',
              expanded
                ? 'glass-surface-elevated cursor-text'
                : 'glass-surface hover:bg-[var(--glass-surface-elevated)] cursor-default',
              isListening
                ? 'ring-2 ring-[var(--accent-primary)]/30 shadow-[var(--focus-ring)]'
                : 'focus-within:shadow-[var(--focus-ring)]'
            )}
          >
            {/* Expanded Multiline Prompt Textarea */}
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => {
                setIsSmoothResize(true);
                setContent(e.target.value);
              }}
              onScroll={updateFades}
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
              aria-label="Prompt"
              disabled={isInputDisabled}
              style={{
                transition: isSmoothResize
                  ? 'height 0.15s ease-out'
                  : 'opacity 0.3s ease-out, transform 0.3s ease-out, height 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
              }}
              className={cn(
                'prompt-scrollbar absolute top-0 inset-x-0 z-[1] w-full resize-none bg-transparent pl-4 pr-12 py-3 text-sm leading-[22px] text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-secondary)]/85 cursor-text',
                expanded
                  ? 'opacity-100 scale-100 translate-y-0'
                  : 'opacity-0 scale-95 -translate-y-1 pointer-events-none',
                isScrolling ? 'overflow-y-auto' : 'overflow-y-hidden',
                (isListening || isLoading) && 'pointer-events-none opacity-75'
              )}
            />

            {/* Top & Bottom Scroll Fades */}
            <div
              ref={topFadeRef}
              style={{ opacity: 0 }}
              className="absolute left-4 right-12 top-0 z-[2] h-7 rounded-tl-3xl bg-gradient-to-b from-[var(--glass-fallback)]/70 via-[var(--glass-fallback)]/30 to-transparent pointer-events-none"
            />
            <div
              ref={bottomFadeRef}
              className="absolute left-4 right-12 z-[2] h-7 bg-gradient-to-t from-[var(--glass-fallback)]/70 via-[var(--glass-fallback)]/30 to-transparent pointer-events-none"
              style={{
                opacity: 0,
                top: `${textareaHeight - 28}px`,
                transition: isSmoothResize
                  ? 'top 0.15s ease-out'
                  : 'top 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
              }}
            />

            {/* Collapsed Interactive Trigger Button */}
            <button
              type="button"
              onClick={expand}
              style={{
                transition: isSmoothResize
                  ? 'none'
                  : 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
              }}
              className={cn(
                'absolute inset-x-0 top-0 z-[1] cursor-text pl-4 pr-12 py-[15px] text-left text-sm font-medium leading-[17px] text-[var(--text-secondary)]/85 outline-none truncate',
                !expanded
                  ? 'opacity-100 scale-100 translate-y-0'
                  : 'opacity-0 scale-105 translate-y-1 pointer-events-none'
              )}
              aria-label="Open prompt input"
            >
              {chatMode === 'agent'
                ? 'Give YINDRA an engineering task...'
                : 'Ask YINDRA anything about programming...'}
            </button>

            {/* Bottom Toolbar Wrapper (Hidden while recording audio visualizer runs) */}
            <div
              className={cn(
                'absolute bottom-2 left-2.5 right-12 z-[10] flex items-center justify-between gap-1 transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]',
                expanded && !isListening
                  ? 'opacity-100 blur-0 translate-y-0 pointer-events-auto'
                  : 'opacity-0 blur-sm translate-y-2 pointer-events-none'
              )}
            >
              {/* Left Group: Morphing Ask/Agent Switch + Model Selector */}
              <div className="flex items-center gap-0.5 min-w-0">
                {onSelectChatMode && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectChatMode(chatMode === 'ask' ? 'agent' : 'ask');
                    }}
                    title={
                      chatMode === 'agent'
                        ? 'Agent Mode (Tools & Workspace). Click for Ask Mode'
                        : 'Ask Mode (Fast Q&A). Click for Agent Mode'
                    }
                    aria-label={`Switch mode. Current: ${chatMode === 'agent' ? 'Agent' : 'Ask'}`}
                    className={cn(
                      'yindra-press yindra-focus group flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-all duration-200 cursor-pointer flex-shrink-0 disabled:opacity-50',
                      chatMode === 'agent'
                        ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <ModeBarsIcon mode={chatMode} />
                    <span className="select-none">
                      <MorphingText text={chatMode === 'agent' ? 'Agent' : 'Ask'} />
                    </span>
                  </button>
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

                {onSelectCodebaseProject &&
                  (codebaseProjects.length > 0 || selectedCodebaseProjectId) && (
                    <div className="relative flex-shrink-0" ref={codebaseMenuRef}>
                      <button
                        type="button"
                        disabled={isLoading}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsCodebaseMenuOpen((prev) => !prev);
                        }}
                        title="Select indexed Codebase project for grounded Q&A"
                        aria-label="Select Codebase project context"
                        aria-expanded={isCodebaseMenuOpen}
                        className={cn(
                          'yindra-press yindra-focus flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50',
                          selectedCodebaseProjectId
                            ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        <FolderCode className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="max-w-[84px] truncate hidden sm:inline">
                          {selectedCodebaseProjectId
                            ? codebaseProjects.find((p) => p.id === selectedCodebaseProjectId)
                                ?.projectName || 'Project'
                            : 'Codebase'}
                        </span>
                      </button>

                      {isCodebaseMenuOpen && (
                        <div
                          role="menu"
                          aria-label="Select codebase project"
                          className="yindra-popover-enter glass-surface-elevated absolute left-0 bottom-full mb-2.5 z-50 w-60 rounded-[18px] p-1.5 space-y-0.5"
                        >
                          <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                            Project Context
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCodebaseProject(null);
                              setIsCodebaseMenuOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[12px] text-left text-xs text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            <span>None (Standard Chat)</span>
                            {!selectedCodebaseProjectId && (
                              <Check className="w-3.5 h-3.5 text-[var(--status-online)]" />
                            )}
                          </button>

                          {codebaseProjects.map((proj) => (
                            <button
                              key={proj.id}
                              type="button"
                              role="menuitem"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectCodebaseProject(proj.id);
                                setIsCodebaseMenuOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[12px] text-left hover:bg-[var(--glass-hover)] cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                                  {proj.projectName}
                                </p>
                                <p className="text-[10px] text-[var(--text-muted)] truncate">
                                  {proj.indexedFiles} files · {proj.status}
                                </p>
                              </div>
                              {selectedCodebaseProjectId === proj.id && (
                                <Check className="w-3.5 h-3.5 text-[var(--status-online)] flex-shrink-0" />
                              )}
                            </button>
                          ))}

                          <div className="pt-1 mt-1 border-t border-[var(--glass-divider)]">
                            <Link
                              href={(() => {
                                const q = new URLSearchParams();
                                if (selectedCodebaseProjectId) {
                                  q.set('projectId', selectedCodebaseProjectId);
                                }
                                if (activeConversationId) {
                                  q.set('conversationId', activeConversationId);
                                }
                                const qs = q.toString();
                                return qs ? `/codebase?${qs}` : '/codebase';
                              })()}
                              className="block px-2.5 py-1.5 rounded-[12px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)]"
                            >
                              Open Codebase Workspace
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {/* Right Group: Language, Voice Mode, Attachments (+) */}
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleLanguage();
                  }}
                  disabled={isInputDisabled}
                  aria-label={`Current speech recognition language is ${language === 'en-IN' ? 'English (India)' : 'Hindi (India)'
                    }. Click to switch.`}
                  title={`Speech language: ${language === 'en-IN' ? 'English (India)' : 'Hindi (India)'
                    }. Click to switch.`}
                  className="yindra-press yindra-focus flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-mono font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer disabled:opacity-40"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{language === 'en-IN' ? 'EN' : 'HI'}</span>
                </button>

                {onOpenVoiceMode && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenVoiceMode();
                    }}
                    disabled={isInputDisabled}
                    aria-label="Enter Voice Mode"
                    title="Open Voice Mode"
                    className="yindra-press yindra-focus flex size-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer disabled:opacity-40"
                  >
                    <AudioLines className="w-3.5 h-3.5" />
                  </button>
                )}

                <div className="relative" ref={uploadMenuRef}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleUploadMenu}
                    disabled={isInputDisabled || attachments.length >= MAX_ATTACHMENTS}
                    aria-label="Choose file type to attach"
                    aria-expanded={isUploadMenuOpen}
                    aria-haspopup="menu"
                    title="Attach file (choose JPEG, PNG, WEBP, PDF, or Code)"
                    className={cn(
                      'yindra-press yindra-focus flex size-7 items-center justify-center rounded-full cursor-pointer disabled:opacity-40 disabled:pointer-events-none',
                      isUploadMenuOpen
                        ? 'bg-[var(--glass-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)]'
                    )}
                  >
                    <PlusIcon />
                  </button>

                  {isUploadMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Select file type to upload"
                      className="yindra-popover-enter glass-surface-elevated absolute right-0 bottom-full mb-2.5 z-50 w-56 rounded-[18px] p-1.5 space-y-0.5"
                    >
                      <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                        Choose file type
                      </div>
                      {UPLOAD_TYPE_OPTIONS.map((option) => (
                        <button
                          key={option.kind}
                          type="button"
                          role="menuitem"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectUploadType(option);
                          }}
                          className={cn(
                            'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[12px] text-left hover:bg-[var(--glass-hover)] cursor-pointer transition-colors',
                            option.kind === 'all' && 'mt-1 pt-2 border-t border-[var(--glass-divider)]'
                          )}
                        >
                          {option.kind === 'jpeg' || option.kind === 'png' || option.kind === 'webp' ? (
                            <ImageIcon className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                          ) : option.kind === 'pdf' ? (
                            <FileText className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                          ) : option.kind === 'code' ? (
                            <FileCode2 className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                          ) : (
                            <Paperclip className="w-3.5 h-3.5 text-[var(--text-secondary)] flex-shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[var(--text-primary)] leading-tight">
                              {option.label}
                            </p>
                            <p className="text-[10px] text-[var(--text-muted)] truncate">
                              {option.subtitle}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Live Audio Wave Visualizer Overlay */}
            <div
              aria-hidden={!isListening}
              className={cn(
                'absolute right-12 bottom-2 z-[10] flex h-8 items-center justify-end gap-[3px] transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]',
                isListening ? 'w-16 opacity-100 translate-x-0' : 'w-0 opacity-0 translate-x-4 pointer-events-none'
              )}
            >
              {audioData.map((val, i) => (
                <div
                  key={i}
                  className="w-1 rounded-full bg-[var(--accent-primary)] transition-[height] duration-75 ease-out"
                  style={{ height: `${Math.max(4, val * 24)}px` }}
                />
              ))}
            </div>

            {/* Unified Circular Action Pill: Morphing Send / Mic / Stop */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={onActionButtonClick}
              disabled={disabled}
              aria-label={
                showArrow
                  ? 'Send message'
                  : showStop
                    ? isLoading
                      ? 'Stop generating'
                      : 'Stop recording'
                    : isSupported
                      ? `Start voice input (${language === 'en-IN' ? 'English - India' : 'Hindi - India'})`
                      : 'Voice input not supported in this browser'
              }
              title={
                showArrow
                  ? 'Send message'
                  : showStop
                    ? isLoading
                      ? 'Stop generating'
                      : 'Stop recording'
                    : isSupported
                      ? `Voice input (${language === 'en-IN' ? 'English - India' : 'Hindi - India'})`
                      : 'Voice input not supported in this browser'
              }
              style={{ borderRadius: 9999 }}
              className={cn(
                'yindra-focus absolute right-2 bottom-2 z-[10] flex h-8 w-8 items-center justify-center transition-all duration-300 outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                showArrow
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] shadow-[var(--shadow-xs)]'
                  : showStop
                    ? 'bg-[var(--text-primary)] text-[var(--accent-contrast)] hover:opacity-85 shadow-[var(--shadow-xs)]'
                    : 'bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--glass-hover)] border border-[var(--glass-border)] shadow-[var(--shadow-xs)]'
              )}
            >
              <span className="relative flex h-full w-full items-center justify-center">
                <span
                  className={cn(
                    'absolute inset-0 flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]',
                    showArrow
                      ? 'opacity-100 scale-100 rotate-0 blur-none'
                      : 'opacity-0 scale-50 rotate-45 blur-[1px] pointer-events-none'
                  )}
                >
                  <ArrowUpIcon />
                </span>
                <span
                  className={cn(
                    'absolute inset-0 flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]',
                    showMic
                      ? 'opacity-100 scale-100 rotate-0 blur-none'
                      : 'opacity-0 scale-50 -rotate-45 blur-[1px] pointer-events-none'
                  )}
                >
                  <MicIcon />
                </span>
                <span
                  className={cn(
                    'absolute inset-0 flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)]',
                    showStop
                      ? 'opacity-100 scale-100 rotate-0 blur-none'
                      : 'opacity-0 scale-50 rotate-45 blur-[1px] pointer-events-none'
                  )}
                >
                  <StopIcon />
                </span>
              </span>
            </button>
          </form>
        </div>

        <div className="text-center mt-2">
          <p className="text-[11px] text-[var(--text-secondary)]">
            YINDRA can make mistakes. Verify critical code and architectural decisions.
          </p>
        </div>
      </div>

      {activeAttachment && (
        <AttachmentGalleryModal
          attachment={activeAttachment.attachment}
          originRect={activeAttachment.rect}
          onClose={() => setActiveAttachment(null)}
        />
      )}
    </>
  );
}

export { ChatInput as GlassComposer };
