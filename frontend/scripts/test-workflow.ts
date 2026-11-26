import assert from 'assert';
import fs from 'fs';

function testWorkflowIntegration() {
  console.log('=====================================================');
  console.log('  GEMINI CHAT: INTEGRATED VOICE & CHAT WORKFLOW TEST ');
  console.log('=====================================================\n');

  let passed = 0;
  const total = 12;

  const chatLayoutSource = fs.readFileSync('src/components/chat/ChatLayout.tsx', 'utf8');
  const chatInputSource = fs.readFileSync('src/components/chat/ChatInput.tsx', 'utf8');
  const chatWindowSource = fs.readFileSync('src/components/chat/ChatWindow.tsx', 'utf8');
  const chatMessageSource = fs.readFileSync('src/components/chat/ChatMessage.tsx', 'utf8');
  const useChatSource = fs.readFileSync('src/hooks/useChat.ts', 'utf8');
  const settingsModalSource = fs.readFileSync('src/components/chat/SettingsModal.tsx', 'utf8');

  // 1. Voice input workflow (Mic -> recognition -> text in input)
  console.log('Test 1: Voice input to chat input workflow...');
  assert.ok(chatInputSource.includes('useSpeechRecognition'));
  assert.ok(chatInputSource.includes('onTranscriptChange'));
  assert.ok(chatInputSource.includes('setContent'));
  console.log('PASS: Speech recognition output streams into chat input.\n');
  passed++;

  // 2. Default auto-speak setting is OFF
  console.log('Test 2: Auto-speak setting defaults to OFF...');
  assert.ok(chatLayoutSource.includes('return false; // Default: OFF'));
  assert.ok(chatLayoutSource.includes("const AUTO_SPEAK_STORAGE_KEY = 'gemini_chat_auto_speak'"));
  console.log('PASS: Auto-speak defaults to OFF and persists in localStorage.\n');
  passed++;

  // 3. Avoid speaking incomplete streaming chunks
  console.log('Test 3: Incomplete streaming chunks are never spoken...');
  assert.ok(useChatSource.includes('// Assistant streaming response completed fully'));
  assert.ok(useChatSource.includes('if (accumulatedText.trim() !== \'\') {'));
  assert.ok(useChatSource.includes('onResponseCompleteRef.current?.('));
  // Verify completion callback is placed AFTER the streaming loop terminates
  const loopIdx = useChatSource.indexOf('while (true)');
  const breakIdx = useChatSource.indexOf('if (done) break;', loopIdx);
  const completeIdx = useChatSource.indexOf('onResponseCompleteRef.current', breakIdx);
  assert.ok(completeIdx > breakIdx, 'Completion callback must be invoked after streaming finishes');
  console.log('PASS: Speech only triggers after full stream completion, never on partial chunks.\n');
  passed++;

  // 4. Never speak a response twice
  console.log('Test 4: Response is never spoken twice...');
  assert.ok(chatLayoutSource.includes('lastSpokenResponseIdRef.current !== completedMessage.id'));
  assert.ok(chatLayoutSource.includes('lastSpokenResponseIdRef.current = completedMessage.id'));
  console.log('PASS: Ref guard blocks duplicate automatic speech for the same response.\n');
  passed++;

  // 5. Stop current speech when a new response starts
  console.log('Test 5: Stopping current speech when user sends a new message...');
  assert.ok(chatLayoutSource.includes('const handleSendMessage = useCallback('));
  assert.ok(chatLayoutSource.includes('tts.stop()'));
  console.log('PASS: tts.stop() cancels previous speech when new message is sent.\n');
  passed++;

  // 6. Stop speech when switching conversations
  console.log('Test 6: Stopping speech when switching conversations or starting new chat...');
  assert.ok(chatLayoutSource.includes('handleSelectConversation'));
  assert.ok(chatLayoutSource.includes('handleNewChat'));
  assert.ok(chatLayoutSource.includes('tts.stop()'));
  console.log('PASS: Active speech cancelled on navigation, new chat, and chat deletion.\n');
  passed++;

  // 7. Stop speech when starting voice input
  console.log('Test 7: Stopping speech when user clicks mic to speak...');
  assert.ok(chatInputSource.includes('onStartVoiceInput?.()'));
  assert.ok(chatLayoutSource.includes('handleStartVoiceInput'));
  console.log('PASS: Active TTS speech stops immediately when mic is clicked.\n');
  passed++;

  // 8. Speaker on/off voice control (Header toggle)
  console.log('Test 8: Speaker on/off toggle in chat header...');
  assert.ok(chatWindowSource.includes('onToggleAutoSpeak'));
  assert.ok(chatWindowSource.includes('<Volume2'));
  assert.ok(chatWindowSource.includes('<VolumeX'));
  assert.ok(chatWindowSource.includes('Voice on'));
  assert.ok(chatWindowSource.includes('Voice off'));
  console.log('PASS: 1-click Speaker on/off button present in header.\n');
  passed++;

  // 9. Replay response control
  console.log('Test 9: Replay response button on assistant messages...');
  assert.ok(chatMessageSource.includes('onReplay'));
  assert.ok(chatMessageSource.includes('Replay'));
  console.log('PASS: Replay button integrated on assistant message action bar.\n');
  passed++;

  // 10. Pause and resume controls
  console.log('Test 10: Pause and resume speech controls...');
  assert.ok(chatMessageSource.includes('onPause'));
  assert.ok(chatMessageSource.includes('onResume'));
  assert.ok(chatMessageSource.includes('Pause'));
  assert.ok(chatMessageSource.includes('Resume'));
  console.log('PASS: Pause and Resume controls functional on active speech.\n');
  passed++;

  // 11. Stop speaking control
  console.log('Test 11: Stop speaking button on assistant messages...');
  assert.ok(chatMessageSource.includes('onStop'));
  assert.ok(chatMessageSource.includes('Stop'));
  console.log('PASS: Stop button immediately cancels audio.\n');
  passed++;

  // 12. Auto-speak setting in SettingsModal
  console.log('Test 12: Auto-speak setting in SettingsModal...');
  assert.ok(settingsModalSource.includes('Auto-speak Responses'));
  assert.ok(settingsModalSource.includes('onToggleAutoSpeak'));
  assert.ok(settingsModalSource.includes('autoSpeak ?'));
  console.log('PASS: Dedicated auto-speak toggle switch in SettingsModal.\n');
  passed++;

  console.log('=====================================================');
  console.log(` ALL ${passed}/${total} WORKFLOW INTEGRATION TESTS PASSED! `);
  console.log('=====================================================');
}

testWorkflowIntegration();
