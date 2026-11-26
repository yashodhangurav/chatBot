'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { AiModelInfo, Conversation } from '@/types/chat';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import {
  Plus,
  Home,
  Folder,
  MessageSquare,
  Trash2,
  Settings,
  ArrowLeftToLine,
  X,
  AlertTriangle,
  Pencil,
  Check,
  Archive,
  ArchiveRestore,
  LogOut,
  Loader2,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Pin,
  PinOff,
  Lock,
} from 'lucide-react';
import { SettingsModal } from './SettingsModal';
import { ThemeToggle } from './ThemeToggle';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { GlassButton, GlassModal, GlassSearch, GlassTabs } from '@/components/glass';
import { cn } from '@/lib/utils';

interface ChatSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation?: (id: string, title: string) => void;
  onTogglePinConversation?: (id: string, isPinned: boolean) => void;
  onArchiveConversation?: (id: string, isArchived: boolean) => void;
  onClearCurrent?: () => void;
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
  onTogglePinConversation,
  onArchiveConversation,
  onClearCurrent,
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
  const [isChatsExpanded, setIsChatsExpanded] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuId]);

  const confirmDelete = () => {
    if (pendingDeleteChat) {
      onDeleteConversation(pendingDeleteChat.id);
      setPendingDeleteChat(null);
    }
  };

  const startRename = (chat: Conversation) => {
    setOpenMenuId(null);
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
          className="yindra-fade-enter fixed inset-0 z-40 bg-black/25 dark:bg-black/55 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onClearAll={onClearAll}
        onClearCurrent={onClearCurrent}
        hasActiveConversation={Boolean(activeId)}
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

      <GlassModal
        isOpen={Boolean(pendingDeleteChat)}
        onClose={() => setPendingDeleteChat(null)}
        maxWidthClass="max-w-sm"
        ariaLabel="Delete conversation confirmation"
      >
        {pendingDeleteChat && (
          <>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-[14px] bg-[var(--danger-soft)] text-[var(--danger)] flex-shrink-0 mt-0.5">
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
              <GlassButton
                variant="glass"
                size="sm"
                onClick={() => setPendingDeleteChat(null)}
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="destructive"
                size="sm"
                onClick={confirmDelete}
              >
                Delete
              </GlassButton>
            </div>
          </>
        )}
      </GlassModal>

      {/* Floating Frosted Glass Sidebar (Desktop) & Drawer (Mobile) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col w-[276px] glass-surface rounded-r-[30px] md:static md:flex-shrink-0 md:rounded-[30px] md:shadow-[var(--shadow-glass-sidebar)] overflow-hidden transition-[transform,width,opacity,border-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
          isCollapsedDesktop
            ? 'md:w-0 md:border-0 md:shadow-none md:opacity-0 md:pointer-events-none'
            : 'md:w-[276px] md:opacity-100'
        )}
      >
        <div className="w-[276px] h-full flex flex-col flex-shrink-0">
          {/* 1. Top Workspace Header (Reference Screenshot Style) */}
          <div className="pt-4 pb-3 px-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-9 rounded-full glass-surface-subtle flex items-center justify-center flex-shrink-0">
                <YindraLogo size={20} />
              </div>
              <span className="font-semibold tracking-tight text-[15px] text-[var(--text-primary)] truncate">
                YINDRA
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleDesktop}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="yindra-press yindra-focus hidden md:flex p-1.5 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <ArrowLeftToLine className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onCloseMobile}
                title="Close sidebar"
                aria-label="Close sidebar"
                className="yindra-press yindra-focus md:hidden p-1.5 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. Translucent Glass Search Pill */}
          {onChangeSearchQuery && (
            <div className="px-4 pb-3">
              <GlassSearch
                value={searchQuery}
                onChange={onChangeSearchQuery}
                placeholder="Search chats..."
                ariaLabel="Search conversations"
              />
            </div>
          )}

          {/* 3. Navigation & Chat History Tree */}
          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-4">
            <div className="space-y-1">
              <div className="px-2.5 pb-0.5 text-[11px] font-medium text-[var(--text-secondary)] tracking-wide">
                Workspace
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleShowArchived?.(false);
                  onChangeSearchQuery?.('');
                  onNewChat();
                  onCloseMobile();
                }}
                className={cn(
                  'yindra-press yindra-focus w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] cursor-pointer',
                  activeId === null && !showArchived
                    ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] shadow-[var(--shadow-glass-pill)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-primary)]/85 hover:bg-[var(--glass-hover)] font-normal'
                )}
              >
                <Home className="w-4 h-4 text-[var(--text-secondary)] flex-shrink-0" />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNewChat();
                  onCloseMobile();
                }}
                className="yindra-press yindra-focus w-full flex items-center justify-between px-3 py-2 rounded-[14px] text-[13px] text-[var(--text-primary)]/85 hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="w-4 h-4 text-[var(--text-secondary)] flex-shrink-0" />
                  <span>New chat</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  Ctrl+K
                </span>
              </button>

              {/* Collapsible History Tree */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsChatsExpanded((prev) => !prev)}
                  className="yindra-press yindra-focus w-full flex items-center justify-between px-3 py-2 rounded-[14px] text-[13px] text-[var(--text-primary)]/85 hover:bg-[var(--glass-hover)] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Folder className="w-4 h-4 text-[var(--text-secondary)] flex-shrink-0" />
                    <span>{showArchived ? 'Archived' : 'Chats'}</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-200',
                      !isChatsExpanded && '-rotate-90'
                    )}
                  />
                </button>

                {isChatsExpanded && (
                  <div className="mt-1 space-y-1">
                    {onToggleShowArchived && (
                      <div className="px-2 pb-1">
                        <GlassTabs<'active' | 'archived'>
                          size="xs"
                          className="w-full"
                          ariaLabel="Conversation filter"
                          value={showArchived ? 'archived' : 'active'}
                          onChange={(val) => onToggleShowArchived(val === 'archived')}
                          items={[
                            { value: 'active', label: 'Recent' },
                            { value: 'archived', label: 'Archived' },
                          ]}
                        />
                      </div>
                    )}

                    <div className="ml-4 pl-2.5 border-l border-[var(--glass-divider)] space-y-0.5">
                      {!isLoaded ? (
                        <div className="px-1 py-2 space-y-2">
                          <div className="h-8 bg-[var(--glass-surface-subtle)] rounded-[14px] animate-pulse" />
                          <div className="h-8 bg-[var(--glass-surface-subtle)] rounded-[14px] animate-pulse opacity-70" />
                        </div>
                      ) : conversations.length === 0 ? (
                        <div className="px-2 py-5 text-left">
                          <p className="text-xs text-[var(--text-muted)]">
                            {searchQuery
                              ? 'No matching chats'
                              : showArchived
                              ? 'No archived chats'
                              : 'No conversations yet'}
                          </p>
                        </div>
                      ) : (
                        <>
                          {conversations.map((chat) => {
                            const isActive = chat.id === activeId;
                            const isEditing = editingId === chat.id;
                            const isMenuOpen = openMenuId === chat.id;

                            return (
                              <div
                                key={chat.id}
                                ref={isMenuOpen ? menuContainerRef : undefined}
                                onClick={() => {
                                  if (isEditing) return;
                                  onSelectConversation(chat.id);
                                  onCloseMobile();
                                }}
                                className={cn(
                                  'yindra-press group relative flex items-center gap-2 px-2.5 py-2 rounded-[16px] text-[13px] cursor-pointer',
                                  isActive
                                    ? 'bg-[var(--glass-active)] border border-[var(--glass-border)] shadow-[var(--shadow-glass-pill)] text-[var(--text-primary)] font-semibold'
                                    : 'border border-transparent text-[var(--text-primary)]/80 hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)] font-normal'
                                )}
                              >
                                <MessageSquare className="w-3.5 h-3.5 flex-shrink-0 text-[var(--text-secondary)]" />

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
                                      className="w-full h-6 rounded-[8px] border border-[var(--border-strong)] bg-[var(--glass-surface-elevated)] px-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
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
                                    <div className="flex-1 min-w-0 pr-2">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {chat.isPinned && (
                                          <Pin className="w-3 h-3 flex-shrink-0 text-[var(--text-secondary)]" />
                                        )}
                                        {chat.isLocked && (
                                          <Lock className="w-3 h-3 flex-shrink-0 text-[var(--text-muted)]" />
                                        )}
                                        <span className="truncate text-[12.5px]">
                                          {chat.title || 'Untitled conversation'}
                                        </span>
                                      </div>
                                      {chat.projectName && (
                                        <span className="block truncate text-[10px] text-[var(--text-muted)] mt-0.5">
                                          {chat.projectName}
                                        </span>
                                      )}
                                    </div>

                                    {/* Right Indicator Dot (idle active) + Three-dot Context Trigger */}
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      {isActive && !isMenuOpen && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-primary)] group-hover:hidden" />
                                      )}

                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenMenuId((prev) =>
                                            prev === chat.id ? null : chat.id
                                          );
                                        }}
                                        aria-label={`Actions for ${chat.title}`}
                                        title="Conversation options"
                                        className={cn(
                                          'p-1 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer transition-opacity',
                                          isMenuOpen
                                            ? 'opacity-100 flex'
                                            : isActive
                                            ? 'opacity-100 md:opacity-0 md:group-hover:opacity-100'
                                            : 'opacity-80 md:opacity-0 md:group-hover:opacity-100'
                                        )}
                                      >
                                        <MoreHorizontal className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    {/* Floating Three-Dot Glass Context Menu */}
                                    {isMenuOpen && (
                                      <div
                                        onClick={(e) => e.stopPropagation()}
                                        className="yindra-popover-enter glass-surface-elevated absolute right-1 top-full mt-1 z-30 w-36 rounded-[16px] p-1 space-y-0.5"
                                      >
                                        {onTogglePinConversation && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuId(null);
                                              onTogglePinConversation(chat.id, !chat.isPinned);
                                            }}
                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[11px] text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                          >
                                            {chat.isPinned ? (
                                              <>
                                                <PinOff className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                                <span>Unpin</span>
                                              </>
                                            ) : (
                                              <>
                                                <Pin className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                                <span>Pin</span>
                                              </>
                                            )}
                                          </button>
                                        )}

                                        {onRenameConversation && (
                                          <button
                                            type="button"
                                            onClick={() => startRename(chat)}
                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[11px] text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                          >
                                            <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                            <span>Rename</span>
                                          </button>
                                        )}

                                        {onArchiveConversation && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuId(null);
                                              onArchiveConversation(chat.id, !showArchived);
                                            }}
                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[11px] text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                          >
                                            {showArchived ? (
                                              <>
                                                <ArchiveRestore className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                                <span>Unarchive</span>
                                              </>
                                            ) : (
                                              <>
                                                <Archive className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                                <span>Archive</span>
                                              </>
                                            )}
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setPendingDeleteChat(chat);
                                          }}
                                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[11px] text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          <span>Delete</span>
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}

                          {conversationsHasMore && onLoadMoreConversations && (
                            <div className="pt-1.5">
                              <button
                                type="button"
                                disabled={isLoadingMoreConversations}
                                onClick={onLoadMoreConversations}
                                className="yindra-press w-full py-1.5 rounded-[12px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer flex items-center justify-center gap-1.5"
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
                  </div>
                )}
              </div>
            </div>

            {/* Subtle Divider + More Section */}
            <div className="pt-2 border-t border-[var(--glass-divider)] space-y-1">
              <div className="px-2.5 pb-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                More
              </div>

              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="yindra-press yindra-focus w-full flex items-center justify-between px-3 py-2 rounded-[14px] text-[13px] text-[var(--text-primary)]/85 hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Settings</span>
                </span>
              </button>

              <div className="flex items-center justify-between px-3 py-1.5">
                <span className="text-xs text-[var(--text-secondary)]">Theme</span>
                <ThemeToggle
                  variant="segmented"
                  onThemeChange={onThemePreferenceChange}
                />
              </div>
            </div>
          </div>

          {/* 4. Bottom Account Card (Reference Screenshot Style) */}
          <div className="px-3.5 py-3 border-t border-[var(--glass-divider)]">
            {user && (
              <div className="flex items-center justify-between gap-2 px-1 py-0.5 rounded-[16px]">
                <Link
                  href="/profile"
                  onClick={onCloseMobile}
                  className="yindra-press flex items-center gap-2.5 min-w-0 flex-1 rounded-[14px] p-1 hover:bg-[var(--glass-hover)]"
                >
                  <div className="size-9 rounded-full bg-[var(--glass-active)] border border-[var(--glass-border)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center flex-shrink-0 shadow-[var(--shadow-glass-pill)]">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                      {user.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      {user.email}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] flex-shrink-0" />
                </Link>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    title="Sign out"
                    aria-label="Sign out"
                    className="yindra-press yindra-focus p-2 rounded-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

export { ChatSidebar as GlassSidebar };
