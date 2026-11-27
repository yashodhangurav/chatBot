'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { handleMarkdownSelectionCopy } from '@/lib/clipboard';

interface MarkdownContentProps {
  content: string;
  contentRef?: React.RefObject<HTMLDivElement | null>;
  isStreaming?: boolean;
  enableCollapsibleSections?: boolean;
}

interface ParsedSection {
  id: string;
  title: string | null;
  markdown: string;
}

const MarkdownStreamContext = createContext<boolean>(false);

const REMARK_PLUGINS = [remarkGfm];

function MarkdownCodeRenderer({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement> & { children?: React.ReactNode }) {
  const isStreaming = useContext(MarkdownStreamContext);
  const match = /language-(\w+)/.exec(className || '');
  const isInline = !match && !String(children).includes('\n');
  const codeString = String(children).replace(/\n$/, '');

  if (isInline) {
    return (
      <code
        className="rounded-md bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)] border border-[var(--border-subtle)] [overflow-wrap:anywhere]"
        {...props}
      >
        {children}
      </code>
    );
  }

  return (
    <CodeBlock
      language={match ? match[1] : ''}
      value={codeString}
      disableHighlight={isStreaming}
    />
  );
}

const MARKDOWN_COMPONENTS: Components = {
  code: MarkdownCodeRenderer as Components['code'],
  h1({ children }) {
    return (
      <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] mt-5 mb-2.5 first:mt-0">
        {children}
      </h1>
    );
  },
  h2({ children }) {
    return (
      <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] mt-4 mb-2 first:mt-0">
        {children}
      </h2>
    );
  },
  h3({ children }) {
    return (
      <h3 className="text-sm font-semibold text-[var(--text-primary)] mt-3 mb-1.5 first:mt-0">
        {children}
      </h3>
    );
  },
  p({ children }) {
    return (
      <p className="my-2.5 leading-relaxed text-[var(--text-primary)] first:mt-0 last:mb-0">
        {children}
      </p>
    );
  },
  ul({ children }) {
    return (
      <ul className="list-disc pl-5 my-2.5 space-y-1 text-[var(--text-primary)] marker:text-[var(--text-muted)]">
        {children}
      </ul>
    );
  },
  ol({ children }) {
    return (
      <ol className="list-decimal pl-5 my-2.5 space-y-1 text-[var(--text-primary)] marker:text-[var(--text-secondary)]">
        {children}
      </ol>
    );
  },
  li({ children }) {
    return <li className="leading-relaxed">{children}</li>;
  },
  blockquote({ children }) {
    return (
      <blockquote className="border-l-2 border-[var(--border-strong)] pl-3.5 my-3 text-[var(--text-secondary)] italic">
        {children}
      </blockquote>
    );
  },
  table({ children }) {
    return (
      <div className="my-4 w-full max-w-full overflow-x-auto overscroll-x-contain rounded-[16px] border border-[var(--code-border)] bg-[var(--code-bg)]">
        <table className="w-full min-w-0 text-xs sm:text-sm text-left border-collapse">
          {children}
        </table>
      </div>
    );
  },
  thead({ children }) {
    return (
      <thead className="bg-[var(--code-header-bg)] text-[var(--text-primary)] border-b border-[var(--code-border)]">
        {children}
      </thead>
    );
  },
  th({ children }) {
    return (
      <th className="px-3 py-2 font-medium border-r border-[var(--border-subtle)] last:border-r-0 align-top">
        {children}
      </th>
    );
  },
  td({ children }) {
    return (
      <td className="px-3 py-2 border-t border-[var(--border-subtle)] border-r last:border-r-0 text-[var(--text-primary)] align-top break-words max-w-[340px]">
        {children}
      </td>
    );
  },
  a({ href, children }) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[var(--accent-primary)] underline underline-offset-2 hover:opacity-85 transition-opacity [overflow-wrap:anywhere]"
      >
        {children}
      </a>
    );
  },
  hr() {
    return <hr className="my-4 border-[var(--border-subtle)]" />;
  },
};

function CodeFenceAwareSplitH2(markdown: string): ParsedSection[] {
  const lines = markdown.split('\n');
  const sections: ParsedSection[] = [];
  let inFence = false;
  let currentTitle: string | null = null;
  let buffer: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }

    if (!inFence && /^##\s+(.+)$/.test(line)) {
      const heading = line.replace(/^##\s+/, '').trim();
      const prevBody = buffer.join('\n').trim();
      if (prevBody || currentTitle) {
        sections.push({
          id: `sec_${sections.length}`,
          title: currentTitle,
          markdown: currentTitle ? `## ${currentTitle}\n\n${prevBody}` : prevBody,
        });
      }
      currentTitle = heading;
      buffer = [];
    } else {
      buffer.push(line);
    }
  }

  const tailBody = buffer.join('\n').trim();
  if (tailBody || currentTitle) {
    sections.push({
      id: `sec_${sections.length}`,
      title: currentTitle,
      markdown: currentTitle ? `## ${currentTitle}\n\n${tailBody}` : tailBody,
    });
  }

  return sections;
}

const SingleMarkdownBlock = React.memo(function SingleMarkdownBlock({
  content,
}: {
  content: string;
}) {
  return (
    <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS}>
      {content}
    </ReactMarkdown>
  );
});

function MarkdownContentComponent({
  content,
  contentRef,
  isStreaming = false,
  enableCollapsibleSections = false,
}: MarkdownContentProps) {
  const sections = useMemo(() => {
    if (isStreaming || !enableCollapsibleSections || content.length < 4200) {
      return null;
    }
    const split = CodeFenceAwareSplitH2(content);
    const titledCount = split.filter((s) => s.title !== null).length;
    return titledCount >= 3 ? split : null;
  }, [content, isStreaming, enableCollapsibleSections]);

  // Keep intro + first 2 titled sections open by default; allow toggling detailed sections
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [allExpanded, setAllExpanded] = useState(false);

  const isSectionOpen = (sec: ParsedSection, idx: number): boolean => {
    if (allExpanded) return true;
    if (expandedMap[sec.id] !== undefined) return expandedMap[sec.id];
    // Intro + first two major sections expanded by default for immediate summary readability
    return sec.title === null || idx <= 2;
  };

  return (
    <MarkdownStreamContext.Provider value={isStreaming}>
      <div
        ref={contentRef}
        onCopy={handleMarkdownSelectionCopy}
        className="min-w-0 w-full max-w-full text-sm leading-relaxed break-words text-[var(--text-primary)]"
      >
        {sections ? (
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
              <span>Long analysis report ({sections.length} sections)</span>
              <button
                type="button"
                onClick={() => setAllExpanded((prev) => !prev)}
                className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {allExpanded ? 'Collapse details' : 'Expand all sections'}
              </button>
            </div>

            {sections.map((sec, idx) => {
              if (!sec.title) {
                return <SingleMarkdownBlock key={sec.id} content={sec.markdown} />;
              }

              const open = isSectionOpen(sec, idx);
              const bodyWithoutTitle = sec.markdown.replace(/^##\s+[^\n]+\n*/, '');

              return (
                <div
                  key={sec.id}
                  className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/35 overflow-hidden min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAllExpanded(false);
                      setExpandedMap((prev) => ({ ...prev, [sec.id]: !open }));
                    }}
                    aria-expanded={open}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-[var(--glass-hover)] cursor-pointer transition-colors"
                  >
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {sec.title}
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] flex-shrink-0">
                      {!open && (
                        <span>
                          {Math.max(1, Math.round(bodyWithoutTitle.length / 100) / 10)}k chars
                        </span>
                      )}
                      {open ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {open && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[var(--border-subtle)] min-w-0">
                      <SingleMarkdownBlock content={bodyWithoutTitle} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <SingleMarkdownBlock content={content} />
        )}
      </div>
    </MarkdownStreamContext.Provider>
  );
}

export const MarkdownContent = React.memo(MarkdownContentComponent);
