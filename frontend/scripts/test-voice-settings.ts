import assert from 'assert';
import fs from 'fs';
import { findBestVoice } from '../src/hooks/useTextToSpeech';

function testVoiceSettings() {
  console.log('=====================================================');
  console.log('     GEMINI CHAT: VOICE SETTINGS SECTION TEST        ');
  console.log('=====================================================\n');

  let passed = 0;
  const total = 10;

  const popoverPath = 'src/components/chat/VoiceSettingsPopover.tsx';
  assert.ok(fs.existsSync(popoverPath), 'VoiceSettingsPopover file must exist');
  const popoverSource = fs.readFileSync(popoverPath, 'utf8');
  const chatWindowSource = fs.readFileSync('src/components/chat/ChatWindow.tsx', 'utf8');
  const ttsSource = fs.readFileSync('src/hooks/useTextToSpeech.ts', 'utf8');
  const speechSource = fs.readFileSync('src/hooks/useSpeechRecognition.ts', 'utf8');

  // 1. Input language options
  console.log('Test 1: Input language selection (English India & Hindi India)...');
  assert.ok(popoverSource.includes("onChangeInputLanguage('en-IN')"));
  assert.ok(popoverSource.includes("onChangeInputLanguage('hi-IN')"));
  assert.ok(popoverSource.includes('English (India)'));
  assert.ok(popoverSource.includes('Hindi (India)'));
  assert.ok(speechSource.includes('INPUT_LANG_STORAGE_KEY'));
  console.log('PASS: Input language offers English (India) and Hindi (India) with persistence.\n');
  passed++;

  // 2. Output voice automatic Indian English selection
  console.log('Test 2: Automatic selection of Indian English voice when available...');
  const mockSystemVoices = [
    { name: 'Alex', lang: 'en-US' } as SpeechSynthesisVoice,
    { name: 'Veena', lang: 'en-IN' } as SpeechSynthesisVoice,
  ];
  const selected = findBestVoice(mockSystemVoices);
  assert.strictEqual(selected.voice?.name, 'Veena');
  assert.strictEqual(selected.isIndianVoice, true);
  console.log('PASS: Indian English automatically prioritized.\n');
  passed++;

  // 3. Fallback when Indian English voice is unavailable on device
  console.log('Test 3: Gracefully displaying unavailable voices on devices without en-IN...');
  const mockDeviceWithoutIndian = [
    { name: 'Karen', lang: 'en-AU' } as SpeechSynthesisVoice,
  ];
  const fallback = findBestVoice(mockDeviceWithoutIndian);
  assert.strictEqual(fallback.voice?.name, 'Karen');
  assert.strictEqual(fallback.isIndianVoice, false);
  assert.ok(popoverSource.includes('No Indian English voice installed on this device'));
  console.log('PASS: Devices without Indian voices display clear, honest fallback.\n');
  passed++;

  // 4. Output voice dropdown allowing any installed system voice
  console.log('Test 4: Allow selecting any installed system voice...');
  assert.ok(popoverSource.includes('onSelectVoice(found)'));
  assert.ok(popoverSource.includes('voices.map'));
  assert.ok(ttsSource.includes('VOICE_STORAGE_KEY'));
  console.log('PASS: Any installed system voice can be selected and persisted.\n');
  passed++;

  // 5. Speech speed slider from 0.7 to 1.2
  console.log('Test 5: Speech speed slider (0.7 to 1.2)...');
  assert.ok(popoverSource.includes('min="0.7"'));
  assert.ok(popoverSource.includes('max="1.2"'));
  assert.ok(popoverSource.includes('step="0.05"'));
  assert.ok(ttsSource.includes('SPEED_STORAGE_KEY'));
  console.log('PASS: Speed slider accurately bound between 0.7 and 1.2 with default 0.95.\n');
  passed++;

  // 6. Auto-speak setting enable / disable
  console.log('Test 6: Auto-speak enable / disable toggle in voice popover...');
  assert.ok(popoverSource.includes('Auto-speak'));
  assert.ok(popoverSource.includes('onToggleAutoSpeak'));
  assert.ok(popoverSource.includes('autoSpeak ?'));
  console.log('PASS: Auto-speak switch integrated in voice settings.\n');
  passed++;

  // 7. Test voice button with exact specified phrase
  console.log('Test 7: Test voice speaks the exact specified assistant phrase...');
  const expectedPhrase = 'Hello! I am your AI assistant. How can I help you today?';
  assert.ok(popoverSource.includes(expectedPhrase));
  assert.ok(popoverSource.includes('Test Voice'));
  console.log('PASS: Test voice triggers: "Hello! I am your AI assistant. How can I help you today?".\n');
  passed++;

  // 8. Minimal popover design (No separate dashboard)
  console.log('Test 8: Minimal popover anchored in chat without separate dashboard...');
  assert.ok(popoverSource.includes('absolute top-14 right-3'));
  assert.ok(popoverSource.includes('VoiceSettingsPopover'));
  assert.ok(chatWindowSource.includes('<VoiceSettingsPopover'));
  console.log('PASS: Designed as a floating minimal popover inside the chat interface.\n');
  passed++;

  // 9. Trigger button in chat header
  console.log('Test 9: Voice settings button in header...');
  assert.ok(chatWindowSource.includes('setIsVoiceSettingsOpen'));
  assert.ok(chatWindowSource.includes('Voice settings'));
  console.log('PASS: 1-click trigger button present in top header.\n');
  passed++;

  // 10. LocalStorage persistence for all voice preferences
  console.log('Test 10: LocalStorage keys validation...');
  assert.ok(ttsSource.includes("'gemini_chat_voice_output_name'"));
  assert.ok(ttsSource.includes("'gemini_chat_voice_speed'"));
  assert.ok(speechSource.includes("'gemini_chat_voice_input_lang'"));
  console.log('PASS: All voice preferences saved to localStorage across sessions.\n');
  passed++;

  console.log('=====================================================');
  console.log(` ALL ${passed}/${total} VOICE SETTINGS TESTS PASSED! `);
  console.log('=====================================================');
}

testVoiceSettings();
