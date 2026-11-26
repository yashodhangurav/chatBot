'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AiModelInfo, Conversation } from '@/types/chat';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import {
  Plus,
  MessageSquare,
  Trash2,
  Settings,
  PanelLeftClose,
  X,
  AlertTriangle,
  Search,
  Pencil,
  Check,
  Archive,
  ArchiveRestore,
  LogOut,
  Loader2,
} from 'lucide-react';
import { SettingsModal } from './SettingsModal';
import { ThemeToggle } from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { cn } from '@/lib/utils';

interface ChatSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation?: (id: string, title: string) => void;
  onArchiveConversation?: (id: string, isArchived: boolean) => void;
  onClearAll: () => void;
  searchQuery?: string;
  onChangeSearchQuery?: (q: string) => void;
  showArchived?: boolean;
  onToggleShowArchived?: (show: boolean) => void;
  conversationsHasMore?: boolean;
  isLoadingMoreConversations?: boolean;
  onLoadMoreConversations?: () => void;
  user?: SafeUserDTO | null;
  onLogout?: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isCollapsedDesktop: boolean;
  onToggleDesktop: () => void;
  isLoaded: boolean;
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

export function ChatSidebar({
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onRenameConversation,
  onArchiveConversation,
  onClearAll,
  searchQuery = '',
  onChangeSearchQuery,
  showArchived = false,
  onToggleShowArchived,
  conversationsHasMore = false,
  isLoadingMoreConversations = false,
  onLoadMoreConversations,
  user = null,
  onLogout,
  isOpenMobile,
  onCloseMobile,
  isCollapsedDesktop,
  onToggleDesktop,
  isLoaded,
  models = [],
  voices,
  selectedVoice,
  isIndianVoice,
  rate,
  autoSpeak,
  onSelectVoice,
  onChangeRate,
  onTestVoice,
  onToggleAutoSpeak,
  onThemePreferenceChange,
}: ChatSidebarProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [pendingDeleteChat, setPendingDeleteChat] = useState<Conversation | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');

  const confirmDelete = () => {
    if (pendingDeleteChat) {
      onDeleteConversation(pendingDeleteChat.id);
      setPendingDeleteChat(null);
    }
  };

  const startRename = (chat: Conversation) => {
    setEditingId(chat.id);
    setEditingTitle(chat.title || 'New Chat');
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim() && onRenameConversation) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  return (
    <>
      {isOpenMobile && (
        <div
          className="yindra-fade-enter fixed inset-0 z-40 bg-black/45 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onClearAll={onClearAll}
        conversationCount={conversations.length}
        user={user}
        onLogout={onLogout}
        models={models}
        voices={voices}
        selectedVoice={selectedVoice}
        isIndianVoice={isIndianVoice}
        rate={rate}
        autoSpeak={autoSpeak}
        onSelectVoice={onSelectVoice}
        onChangeRate={onChangeRate}
        onTestVoice={onTestVoice}
        onToggleAutoSpeak={onToggleAutoSpeak}
        onThemePreferenceChange={onThemePreferenceChange}
      />

      {pendingDeleteChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="yindra-fade-enter fixed inset-0 bg-black/45"
            onClick={() => setPendingDeleteChat(null)}
          />
          <div className="yindra-popover-enter relative w-full max-w-sm rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-popover)] p-5 z-10">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] flex-shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Delete conversation?
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  This will permanently delete &ldquo;
                  <span className="font-medium text-[var(--text-primary)] truncate inline-block max-w-[200px] align-bottom">
                    {pendingDeleteChat.title}
                  </span>
                  &rdquo; and its messages.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPendingDeleteChat(null)}
                className="h-8 text-xs font-medium"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={confirmDelete}
                className="h-8 text-xs font-medium"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col w-[268px] bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] overflow-hidden md:static md:flex-shrink-0 transition-[transform,width,opacity,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
          isCollapsedDesktop
            ? 'md:w-0 md:border-r-0 md:opacity-0 md:pointer-events-none'
            : 'md:w-[268px] md:opacity-100'
        )}
      >
        <div className="w-[268px] h-full flex flex-col flex-shrink-0">
          {/* Header Branding */}
          <div className="h-14 flex items-center justify-between px-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 px-1">
              <YindraLogo size={22} showWordmark={true} />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleDesktop}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="yindra-press yindra-focus hidden md:flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onCloseMobile}
                title="Close sidebar"
                aria-label="Close sidebar"
                className="yindra-press yindra-focus md:hidden p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary Actions: New Chat & Search */}
          <div className="p-3 space-y-2 border-b border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              className="yindra-press yindra-focus w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs sm:text-sm font-medium shadow-[var(--shadow-xs)] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>New chat</span>
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)] font-normal">
                Ctrl+K
              </span>
            </button>

            {onChangeSearchQuery && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onChangeSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  aria-label="Search conversations"
                  className="yindra-focus w-full h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onChangeSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {onToggleShowArchived && (
              <div className="flex items-center gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => onToggleShowArchived(false)}
                  className={cn(
                    'flex-1 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                    !showArchived
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => onToggleShowArchived(true)}
                  className={cn(
                    'flex-1 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                    showArchived
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Archived
                </button>
              </div>
            )}
          </div>

          {/* Conversation History List */}
          <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-0.5">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)] tracking-wider uppercase">
              {showArchived ? 'Archived' : 'Recent'}
            </div>

            {!isLoaded ? (
              <div className="px-2 py-2 space-y-2">
                <div className="h-8 bg-[var(--bg-secondary)] rounded-lg animate-pulse" />
                <div className="h-8 bg-[var(--bg-secondary)]/70 rounded-lg animate-pulse" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <p className="text-xs text-[var(--text-secondary)]">
                  {searchQuery
                    ? 'No matching conversations'
                    : showArchived
                    ? 'No archived conversations'
                    : 'No previous conversations'}
                </p>
              </div>
            ) : (
              <>
                {conversations.map((chat) => {
                  const isActive = chat.id === activeId;
                  const isEditing = editingId === chat.id;

                  return (
                    <div
                      key={chat.id}
                      onClick={() => {
                        if (isEditing) return;
                        onSelectConversation(chat.id);
                        onCloseMobile();
                      }}
                      className={cn(
                        'yindra-press group relative flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm cursor-pointer',
                        isActive
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {isActive ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] flex-shrink-0" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 flex-shrink-0 text-[var(--text-muted)]" />
                      )}

                      {isEditing ? (
                        <div
                          className="flex-1 flex items-center gap-1 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') {
                                setEditingId(null);
                                setEditingTitle('');
                              }
                            }}
                            className="w-full h-6 rounded border border-[var(--accent-primary)] bg-[var(--bg-primary)] px-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={commitRename}
                            aria-label="Save title"
                            className="p-0.5 text-[var(--status-online)] hover:opacity-80 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="flex-1 truncate text-xs pr-14">
                            {chat.title || 'Untitled conversation'}
                          </span>

                          <div className="absolute right-1.5 flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                            {onRenameConversation && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startRename(chat);
                                }}
                                title="Rename conversation"
                                aria-label={`Rename conversation ${chat.title}`}
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}

                            {onArchiveConversation && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onArchiveConversation(chat.id, !showArchived);
                                }}
                                title={showArchived ? 'Unarchive conversation' : 'Archive conversation'}
                                aria-label={`${showArchived ? 'Unarchive' : 'Archive'} conversation ${chat.title}`}
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
                              >
                                {showArchived ? (
                                  <ArchiveRestore className="w-3 h-3" />
                                ) : (
                                  <Archive className="w-3 h-3" />
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteChat(chat);
                              }}
                              title="Delete conversation"
                              aria-label={`Delete conversation ${chat.title}`}
                              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-secondary)] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}

                {conversationsHasMore && onLoadMoreConversations && (
                  <div className="pt-2 px-1">
                    <button
                      type="button"
                      disabled={isLoadingMoreConversations}
                      onClick={onLoadMoreConversations}
                      className="yindra-press w-full py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {isLoadingMoreConversations ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Loading...</span>
                        </>
                      ) : (
                        <span>Load older chats</span>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer: User Profile, Settings & Theme */}
          <div className="p-2.5 border-t border-[var(--border-subtle)] space-y-2">
            {user && (
              <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                <Link
                  href="/profile"
                  onClick={onCloseMobile}
                  className="flex items-center gap-2 min-w-0 flex-1 hover:opacity-80 transition-opacity"
                >
                  <div className="w-6 h-6 rounded-md bg-[var(--text-primary)] text-[var(--bg-primary)] text-[10px] font-semibold flex items-center justify-center flex-shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {user.name}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)] truncate">
                      {user.email}
                    </p>
                  </div>
                </Link>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    title="Sign out"
                    aria-label="Sign out"
                    className="yindra-press p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="yindra-press yindra-focus flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="font-medium">Settings</span>
              </button>

              <ThemeToggle
                variant="segmented"
                onThemeChange={onThemePreferenceChange}
              />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
