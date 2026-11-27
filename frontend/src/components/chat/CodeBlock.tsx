'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import Prism from 'prismjs';

// Pre-load common languages for Prism highlighting
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-markdown';
import 'prismjs/components/prism-yaml';

interface CodeBlockProps {
  language: string;
  value: string;
  showLineNumbers?: boolean;
  highlightStartLine?: number | null;
  highlightEndLine?: number | null;
  fileName?: string | null;
  disableHighlight?: boolean;
}

const MAX_HIGHLIGHT_CHARS = 70000;
const LINE_GROUP_SIZE = 50;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolvePrismLangKey(lang: string): string {
  if (lang === 'js' || lang === 'javascript') return 'javascript';
  if (lang === 'ts' || lang === 'typescript') return 'typescript';
  if (lang === 'tsx' || lang === 'typescript (react)') return 'tsx';
  if (lang === 'jsx' || lang === 'javascript (react)') return 'jsx';
  if (lang === 'py' || lang === 'python') return 'python';
  if (lang === 'sh' || lang === 'shell' || lang === 'zsh' || lang === 'bash') return 'bash';
  return lang;
}

function CodeBlockComponent({
  language,
  value,
  showLineNumbers = false,
  highlightStartLine = null,
  highlightEndLine = null,
  fileName = null,
  disableHighlight = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightLineRef = useRef<HTMLDivElement>(null);
  const isLargeBlock = value.length > 3500;
  const [isVisible, setIsVisible] = useState(!isLargeBlock);

  const cleanLang = (language || '').toLowerCase().trim();

  // Defer off-screen large code block highlighting until visible
  useEffect(() => {
    if (isVisible) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      const t = window.setTimeout(() => setIsVisible(true), 0);
      return () => window.clearTimeout(t);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible]);

  // Smoothly scroll highlighted line into view inside Source Viewer
  useEffect(() => {
    if (highlightStartLine != null && highlightLineRef.current) {
      highlightLineRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [highlightStartLine, value]);

  // Highlight code safely (skip heavy Prism parsing while streaming or over max limit)
  const highlightedHtml = useMemo(() => {
    if (disableHighlight || !isVisible || value.length > MAX_HIGHLIGHT_CHARS) {
      return escapeHtml(value);
    }

    const langKey = resolvePrismLangKey(cleanLang);
    if (langKey && Prism.languages[langKey]) {
      try {
        return Prism.highlight(value, Prism.languages[langKey], langKey);
      } catch {
        // Safe fallback to escaped HTML
      }
    }

    return escapeHtml(value);
  }, [value, cleanLang, disableHighlight, isVisible]);

  // Group line-numbered source code into 50-line blocks so Chromium skips layout on off-screen blocks
  const lineGroups = useMemo(() => {
    if (!showLineNumbers) return [];
    const lines = highlightedHtml.split('\n');
    const groups: Array<{ startLine: number; lines: string[] }> = [];
    for (let i = 0; i < lines.length; i += LINE_GROUP_SIZE) {
      groups.push({
        startLine: i + 1,
        lines: lines.slice(i, i + LINE_GROUP_SIZE),
      });
    }
    return groups;
  }, [highlightedHtml, showLineNumbers]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write error ignored silently
    }
  };

  const displayLanguage = fileName ? `${fileName} (${cleanLang || 'text'})` : cleanLang || 'text';

  return (
    <div
      ref={containerRef}
      className="relative my-3.5 min-w-0 max-w-full rounded-[18px] border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden text-[var(--code-text)] font-mono text-xs sm:text-[13px] shadow-[var(--shadow-glass-pill)] yindra-surface"
    >
      {/* Code Header Bar */}
      <div
        data-clipboard-ignore="true"
        className="flex items-center justify-between px-4 py-2 bg-[var(--code-header-bg)] border-b border-[var(--code-border)] text-xs text-[var(--text-secondary)] select-none"
      >
        <span className="font-mono lowercase tracking-wide text-[11px] text-[var(--text-secondary)] font-medium truncate pr-2">
          {displayLanguage}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label="Copy code to clipboard"
          className="yindra-press yindra-focus flex items-center gap-1.5 px-2.5 py-0.5 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer flex-shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--status-online)]" />
              <span className="text-[11px] font-sans text-[var(--status-online)] font-medium">
                Copied
              </span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="text-[11px] font-sans">Copy code</span>
            </>
          )}
        </button>
      </div>

      {/* Scrollable Code Body */}
      {showLineNumbers ? (
        <pre className="p-3 overflow-x-auto overscroll-x-contain leading-relaxed text-[var(--code-text)] font-mono text-xs sm:text-[13px] max-w-full">
          <code>
            {lineGroups.map((group) => (
              <div
                key={group.startLine}
                style={{
                  contentVisibility: lineGroups.length > 4 ? 'auto' : 'visible',
                  containIntrinsicSize: 'auto 1050px',
                }}
              >
                {group.lines.map((lineHtml, offset) => {
                  const lineNum = group.startLine + offset;
                  const isHighlighted =
                    highlightStartLine != null &&
                    lineNum >= highlightStartLine &&
                    lineNum <= (highlightEndLine ?? highlightStartLine);
                  const isTargetLine = highlightStartLine != null && lineNum === highlightStartLine;
                  return (
                    <div
                      key={lineNum}
                      ref={isTargetLine ? highlightLineRef : undefined}
                      className={`flex gap-3 px-1.5 rounded ${
                        isHighlighted ? 'bg-[var(--glass-active)]' : ''
                      }`}
                    >
                      <span className="w-9 flex-shrink-0 select-none text-right text-[11px] text-[var(--text-muted)]">
                        {lineNum}
                      </span>
                      <span
                        className="flex-1 whitespace-pre"
                        dangerouslySetInnerHTML={{ __html: lineHtml || ' ' }}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </code>
        </pre>
      ) : (
        <pre className="p-3.5 overflow-x-auto overscroll-x-contain leading-relaxed text-[var(--code-text)] font-mono text-xs sm:text-[13px] max-w-full">
          <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
        </pre>
      )}
    </div>
  );
}

export const CodeBlock = React.memo(CodeBlockComponent);
