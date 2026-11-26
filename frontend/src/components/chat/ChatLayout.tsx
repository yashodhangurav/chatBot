'use client';

import React, { useState, useRef, useCallback, useSyncExternalStore } from 'react';
import { useChat } from '@/hooks/useChat';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { ChatMessageItem } from '@/types/chat';
import { SpeechLanguage } from '@/hooks/useSpeechRecognition';
import { SafeUserDTO } from '@/types/user';
import { cn } from '@/lib/utils';
import { ChatSidebar } from './ChatSidebar';
import { ChatWindow } from './ChatWindow';

const AUTO_SPEAK_STORAGE_KEY = 'gemini_chat_auto_speak';
const INPUT_LANG_STORAGE_KEY = 'gemini_chat_voice_input_lang';

function subscribeAutoSpeak(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('auto-speak-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('auto-speak-change', callback);
  };
}

function getAutoSpeakSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(AUTO_SPEAK_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getAutoSpeakServerSnapshot(): boolean {
  return false;
}

function subscribeInputLang(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('voice-input-lang-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('voice-input-lang-change', callback);
  };
}

function getInputLangSnapshot(): SpeechLanguage {
  if (typeof window === 'undefined') return 'en-IN';
  try {
    const saved = localStorage.getItem(INPUT_LANG_STORAGE_KEY);
    return saved === 'hi-IN' ? 'hi-IN' : 'en-IN';
  } catch {
    return 'en-IN';
  }
}

function getInputLangServerSnapshot(): SpeechLanguage {
  return 'en-IN';
}

export interface ChatLayoutProps {
  initialUser?: SafeUserDTO | null;
}

export function ChatLayout({ initialUser = null }: ChatLayoutProps) {
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [isCollapsedDesktop, setIsCollapsedDesktop] = useState(false);

  const autoSpeak = useSyncExternalStore(
    subscribeAutoSpeak,
    getAutoSpeakSnapshot,
    getAutoSpeakServerSnapshot
  );

  const inputLanguage = useSyncExternalStore(
    subscribeInputLang,
    getInputLangSnapshot,
    getInputLangServerSnapshot
  );

  const tts = useTextToSpeech({ defaultRate: 0.95 });
  const lastSpokenResponseIdRef = useRef<string | null>(null);

  const toggleAutoSpeak = useCallback(() => {
    const next = !getAutoSpeakSnapshot();
    try {
      localStorage.setItem(AUTO_SPEAK_STORAGE_KEY, String(next));
    } catch {
      // Safe fallback
    }
    window.dispatchEvent(new Event('auto-speak-change'));
  }, []);

  const setInputLanguage = useCallback((newLang: SpeechLanguage) => {
    try {
      localStorage.setItem(INPUT_LANG_STORAGE_KEY, newLang);
    } catch {
      // Safe fallback
    }
    window.dispatchEvent(new Event('voice-input-lang-change'));
  }, []);

  const handleAssistantResponseComplete = useCallback(
    (completedMessage: ChatMessageItem) => {
      if (
        autoSpeak &&
        completedMessage.content &&
        lastSpokenResponseIdRef.current !== completedMessage.id
      ) {
        lastSpokenResponseIdRef.current = completedMessage.id;
        tts.stop();
        tts.speak(completedMessage.content, completedMessage.id);
      }
    },
    [autoSpeak, tts]
  );

  const {
    user,
    conversations,
    activeConversationId,
    activeConversation,
    messages,
    isLoading,
    isLoaded,
    searchQuery,
    setSearchQuery,
    showArchived,
    setShowArchived,
    conversationsHasMore,
    isLoadingMoreConversations,
    loadMoreConversations,
    hasMoreMessages,
    isLoadingOlderMessages,
    loadOlderMessages,
    models,
    projects,
    isLoadingModels,
    selectedProvider,
    selectedModel,
    chatMode,
    workspaceInfo,
    selectModel,
    selectChatMode,
    selectThemePreference,
    refreshModels,
    createProject,
    sendMessage,
    approveAgentAction,
    stopGeneration,
    retryLastMessage,
    regenerateResponse,
    clearCurrentConversation,
    startNewChat,
    selectConversation,
    renameConversation,
    togglePinConversation,
    shareConversation,
    unshareConversation,
    lockConversation,
    unlockConversation,
    relockConversation,
    removeConversationLock,
    moveConversationToProject,
    archiveConversation,
    deleteConversation,
    clearAllConversations,
    logout,
  } = useChat({
    initialUser,
    onAssistantResponseComplete: handleAssistantResponseComplete,
  });

  const handleSendMessage = useCallback(
    (text: string, files?: File[]) => {
      tts.stop();
      sendMessage(text, undefined, files);
    },
    [sendMessage, tts]
  );

  const handleRegenerate = useCallback(
    (messageId: string) => {
      tts.stop();
      regenerateResponse(messageId);
    },
    [regenerateResponse, tts]
  );

  const handleRetry = useCallback(() => {
    tts.stop();
    retryLastMessage();
  }, [retryLastMessage, tts]);

  const handleStartVoiceInput = useCallback(() => {
    tts.stop();
  }, [tts]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      tts.stop();
      selectConversation(id);
    },
    [selectConversation, tts]
  );

  const handleNewChat = useCallback(() => {
    tts.stop();
    startNewChat();
  }, [startNewChat, tts]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      tts.stop();
      deleteConversation(id);
    },
    [deleteConversation, tts]
  );

  const handleClearAll = useCallback(() => {
    tts.stop();
    clearAllConversations();
  }, [clearAllConversations, tts]);

  const handleClearCurrent = useCallback(() => {
    tts.stop();
    clearCurrentConversation();
  }, [clearCurrentConversation, tts]);

  return (
    <div
      className={cn(
        'flex h-screen w-full overflow-hidden yindra-canvas text-[var(--text-primary)] p-0 md:p-3 transition-[gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
        isCollapsedDesktop ? 'md:gap-0' : 'md:gap-3'
      )}
    >
      {/* Floating Apple Liquid Glass Sidebar */}
      <ChatSidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={renameConversation}
        onTogglePinConversation={togglePinConversation}
        onArchiveConversation={archiveConversation}
        onClearCurrent={handleClearCurrent}
        onClearAll={handleClearAll}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        showArchived={showArchived}
        onToggleShowArchived={setShowArchived}
        conversationsHasMore={conversationsHasMore}
        isLoadingMoreConversations={isLoadingMoreConversations}
        onLoadMoreConversations={loadMoreConversations}
        user={user}
        onLogout={logout}
        isOpenMobile={isOpenMobile}
        onCloseMobile={() => setIsOpenMobile(false)}
        isCollapsedDesktop={isCollapsedDesktop}
        onToggleDesktop={() => setIsCollapsedDesktop((prev) => !prev)}
        isLoaded={isLoaded}
        models={models}
        voices={tts.voices}
        selectedVoice={tts.selectedVoice}
        isIndianVoice={tts.isIndianVoice}
        rate={tts.rate}
        autoSpeak={autoSpeak}
        onSelectVoice={tts.setVoice}
        onChangeRate={tts.setRate}
        onTestVoice={(text) => tts.speak(text, 'test')}
        onToggleAutoSpeak={toggleAutoSpeak}
        onThemePreferenceChange={selectThemePreference}
      />

      {/* Main Chat Canvas */}
      <ChatWindow
        messages={messages}
        isLoading={isLoading}
        activeTitle={activeConversation?.title}
        activeConversation={activeConversation}
        projects={projects}
        onTogglePinConversation={togglePinConversation}
        onRenameConversation={renameConversation}
        onShareConversation={shareConversation}
        onUnshareConversation={unshareConversation}
        onLockConversation={lockConversation}
        onUnlockConversation={unlockConversation}
        onRelockConversation={relockConversation}
        onRemoveConversationLock={removeConversationLock}
        onMoveConversationToProject={moveConversationToProject}
        onCreateProject={createProject}
        onArchiveConversation={archiveConversation}
        onSendMessage={handleSendMessage}
        onStopGeneration={stopGeneration}
        onRetry={handleRetry}
        onRegenerate={handleRegenerate}
        onClearConversation={handleClearCurrent}
        onOpenMobileSidebar={() => setIsOpenMobile(true)}
        isCollapsedDesktop={isCollapsedDesktop}
        onToggleDesktopSidebar={() => setIsCollapsedDesktop((prev) => !prev)}
        onNewChat={handleNewChat}
        models={models}
        selectedProvider={selectedProvider}
        selectedModel={selectedModel}
        onSelectModel={selectModel}
        onRefreshModels={refreshModels}
        isLoadingModels={isLoadingModels}
        chatMode={chatMode}
        onSelectChatMode={selectChatMode}
        workspaceInfo={workspaceInfo}
        onApproveAgentAction={approveAgentAction}
        isSpeaking={tts.isSpeaking}
        isPaused={tts.isPaused}
        currentMessageId={tts.currentMessageId}
        onSpeak={tts.speak}
        onPause={tts.pause}
        onResume={tts.resume}
        onStop={tts.stop}
        onReplay={tts.replay}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={toggleAutoSpeak}
        onStartVoiceInput={handleStartVoiceInput}
        hasMoreMessages={hasMoreMessages}
        isLoadingOlderMessages={isLoadingOlderMessages}
        onLoadOlderMessages={loadOlderMessages}
        inputLanguage={inputLanguage}
        onChangeInputLanguage={setInputLanguage}
        voices={tts.voices}
        selectedVoice={tts.selectedVoice}
        isIndianVoice={tts.isIndianVoice}
        rate={tts.rate}
        onSelectVoice={tts.setVoice}
        onChangeRate={tts.setRate}
        onTestVoice={(text) => tts.speak(text, 'test')}
      />
    </div>
  );
}
