'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from './CodeBlock';
import { handleMarkdownSelectionCopy } from '@/lib/clipboard';

interface MarkdownContentProps {
  content: string;
  contentRef?: React.RefObject<HTMLDivElement | null>;
}

export function MarkdownContent({ content, contentRef }: MarkdownContentProps) {
  return (
    <div
      ref={contentRef}
      onCopy={handleMarkdownSelectionCopy}
      className="max-w-none text-sm leading-relaxed break-words text-[var(--text-primary)]"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const isInline = !match && !String(children).includes('\n');
            const codeString = String(children).replace(/\n$/, '');

            if (isInline) {
              return (
                <code
                  className="rounded-md bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)] border border-[var(--border-subtle)]"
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
              />
            );
          },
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
              <div className="my-4 overflow-x-auto rounded-[16px] border border-[var(--code-border)] bg-[var(--code-bg)]">
                <table className="w-full text-xs sm:text-sm text-left border-collapse">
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
              <th className="px-3 py-2 font-medium border-r border-[var(--border-subtle)] last:border-r-0">
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td className="px-3 py-2 border-t border-[var(--border-subtle)] border-r last:border-r-0 text-[var(--text-primary)]">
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
                className="text-[var(--accent-primary)] underline underline-offset-2 hover:opacity-85 transition-opacity"
              >
                {children}
              </a>
            );
          },
          hr() {
            return <hr className="my-4 border-[var(--border-subtle)]" />;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
