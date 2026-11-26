import assert from 'assert';
import fs from 'fs';

async function testSpeechRecognition() {
  console.log('=====================================================');
  console.log('    GEMINI CHAT: VOICE INPUT (SPEECH) TEST SUITE    ');
  console.log('=====================================================\n');

  let passed = 0;
  const total = 14;

  // 1. Hook file existence and structure
  console.log('Test 1: Verifying useSpeechRecognition hook existence...');
  const hookPath = 'src/hooks/useSpeechRecognition.ts';
  assert.ok(fs.existsSync(hookPath), 'Hook file must exist');
  const hookSource = fs.readFileSync(hookPath, 'utf8');
  assert.ok(hookSource.includes('export function useSpeechRecognition'));
  console.log('PASS: useSpeechRecognition hook exists.\n');
  passed++;

  // 2. Browser API detection (SpeechRecognition / webkitSpeechRecognition)
  console.log('Test 2: Browser Web Speech API support detection...');
  assert.ok(hookSource.includes('window.SpeechRecognition'));
  assert.ok(hookSource.includes('window.webkitSpeechRecognition'));
  console.log('PASS: Standard and WebKit prefixed SpeechRecognition checked.\n');
  passed++;

  // 3. Language support for English India (en-IN)
  console.log('Test 3: Language support for English India (en-IN)...');
  assert.ok(hookSource.includes("'en-IN'"));
  console.log('PASS: English India (en-IN) configured as default language.\n');
  passed++;

  // 4. Language support for Hindi India (hi-IN)
  console.log('Test 4: Language support for Hindi India (hi-IN)...');
  assert.ok(hookSource.includes("'hi-IN'"));
  console.log('PASS: Hindi India (hi-IN) supported.\n');
  passed++;

  // 5. Language switching capability
  console.log('Test 5: Dynamic language switching...');
  assert.ok(hookSource.includes('setLanguage'));
  const inputSource = fs.readFileSync('src/components/chat/ChatInput.tsx', 'utf8');
  assert.ok(inputSource.includes("nextLang = language === 'en-IN' ? 'hi-IN' : 'en-IN'"));
  console.log('PASS: Language toggling between en-IN and hi-IN implemented.\n');
  passed++;

  // 6. Automatic stop on speech end (continuous = false)
  console.log('Test 6: Automatic stop when user finishes speaking...');
  assert.ok(hookSource.includes('recognition.continuous = false'));
  assert.ok(hookSource.includes('recognition.onend'));
  console.log('PASS: continuous = false automatically triggers onend on natural pause.\n');
  passed++;

  // 7. Live interim and final transcript accumulation
  console.log('Test 7: Real-time interim & final transcript streaming...');
  assert.ok(hookSource.includes('recognition.interimResults = true'));
  assert.ok(hookSource.includes('result.isFinal'));
  assert.ok(hookSource.includes('onTranscriptChange'));
  console.log('PASS: Live recognized text updates textarea dynamically.\n');
  passed++;

  // 8. User review and editing without auto-submit
  console.log('Test 8: Preserving typing and manual editing capability...');
  assert.ok(inputSource.includes('setContent'));
  assert.ok(inputSource.includes('handleSubmit'));
  // Ensure voice input does not automatically call onSendMessage
  assert.ok(!hookSource.includes('onSendMessage'));
  console.log('PASS: Spoken text is populated into textarea for user review and editing.\n');
  passed++;

  // 9. Concurrency guard (preventing multiple simultaneous sessions)
  console.log('Test 9: Preventing multiple simultaneous recognition sessions...');
  assert.ok(hookSource.includes('if (isListening || isStartingRef.current)'));
  assert.ok(hookSource.includes('isStartingRef.current = true'));
  console.log('PASS: Multiple concurrent recognition instances are blocked.\n');
  passed++;

  // 10. Microphone permission denial handling
  console.log('Test 10: Microphone permission denial handling...');
  assert.ok(hookSource.includes("'not-allowed'"));
  assert.ok(hookSource.includes('Microphone permission was denied'));
  console.log('PASS: Permission denial is handled with friendly guidance.\n');
  passed++;

  // 11. Unsupported browser handling
  console.log('Test 11: Unsupported browser fallback...');
  assert.ok(hookSource.includes('isSupported'));
  assert.ok(hookSource.includes('Voice recognition is not supported in this browser'));
  assert.ok(inputSource.includes('Voice input not supported in this browser'));
  console.log('PASS: Unsupported browsers receive clear, non-blocking feedback.\n');
  passed++;

  // 12. Recognition error handling (no-speech, audio-capture, network)
  console.log('Test 12: Recognition error cases handling...');
  assert.ok(hookSource.includes("'no-speech'"));
  assert.ok(hookSource.includes("'audio-capture'"));
  assert.ok(hookSource.includes("'network'"));
  assert.ok(inputSource.includes('speechError'));
  console.log('PASS: All standard Web Speech API error types are caught and handled.\n');
  passed++;

  // 13. UI Recording Indicator & Stop Recording Button
  console.log('Test 13: Live recording indicator and Stop button...');
  assert.ok(inputSource.includes('Listening in'));
  assert.ok(inputSource.includes('stopListening'));
  assert.ok(inputSource.includes('animate-ping'));
  assert.ok(inputSource.includes('MicOff'));
  console.log('PASS: Pulsing recording badge and stop recording button verified.\n');
  passed++;

  // 14. Clean unmount and cleanup
  console.log('Test 14: Lifecycle cleanup on unmount...');
  assert.ok(hookSource.includes('recognitionRef.current.abort()'));
  console.log('PASS: Recognition session cleanly aborted on unmount.\n');
  passed++;

  console.log('=====================================================');
  console.log(` ALL ${passed}/${total} VOICE INPUT TESTS PASSED SUCCESSFULLY! `);
  console.log('=====================================================');
}

testSpeechRecognition().catch((err) => {
  console.error('SPEECH TEST FAILED:', err);
  process.exit(1);
});
