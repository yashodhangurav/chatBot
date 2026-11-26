'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, Loader2, Lock } from 'lucide-react';
import { apiShare } from '@/lib/api/client';
import { ChatMessageItem } from '@/types/chat';
import { ChatMessage } from '@/components/chat/ChatMessage';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassButton, GlassCard } from '@/components/glass';
import { useTheme } from '@/components/providers/ThemeProvider';

interface SharedConversationMeta {
  id: string;
  title: string;
  selectedProvider?: string;
  selectedModel?: string;
  chatMode?: string;
  sharedAt?: number | null;
  createdAt: number;
}

function formatDateSafe(value: number | null | undefined, mounted: boolean): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  if (!mounted) {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(d);
  }
  return d.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export default function SharedConversationPage() {
  const params = useParams<{ token: string }>();
  const { mounted } = useTheme();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [conversation, setConversation] = useState<SharedConversationMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiShare.getByToken(token);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok || !data?.conversation) {
          setError(data?.error || 'This shared conversation is unavailable.');
          return;
        }

        setConversation(data.conversation as SharedConversationMeta);
        setMessages(Array.isArray(data.messages) ? (data.messages as ChatMessageItem[]) : []);
      } catch {
        if (!cancelled) {
          setError('Unable to reach YINDRA right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const effectiveError = !token ? 'Invalid share link.' : error;

  return (
    <div className="min-h-screen yindra-canvas text-[var(--text-primary)] flex flex-col">
      <header className="sticky top-0 z-20 px-4 sm:px-6 pt-3 pb-2">
        <div className="max-w-3xl mx-auto h-14 px-4 glass-surface rounded-[20px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="size-7 rounded-full glass-surface-subtle flex items-center justify-center flex-shrink-0"
              aria-label="YINDRA Home"
            >
              <YindraLogo size={15} />
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
                {conversation?.title || 'Shared Conversation'}
              </h1>
              {conversation?.sharedAt && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Shared {formatDateSafe(conversation.sharedAt, mounted)}
                </p>
              )}
            </div>
          </div>

          <Link href="/">
            <GlassButton variant="primary" size="sm">
              <span>Open YINDRA</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </GlassButton>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--text-primary)]" />
            <span>Loading shared conversation...</span>
          </div>
        ) : effectiveError ? (
          <div className="py-16 flex justify-center">
            <GlassCard surface="main" radius="card" className="max-w-md w-full p-6 text-center space-y-4">
              <div className="mx-auto size-11 rounded-full glass-surface-subtle flex items-center justify-center text-[var(--text-primary)]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Conversation unavailable
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {effectiveError}
                </p>
              </div>
              <div>
                <Link href="/">
                  <GlassButton variant="glass" size="sm">
                    Go to YINDRA
                  </GlassButton>
                </Link>
              </div>
            </GlassCard>
          </div>
        ) : messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
            This shared conversation has no messages yet.
          </div>
        ) : (
          <div className="space-y-2 pb-10">
            {messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
