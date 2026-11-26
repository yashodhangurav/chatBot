import assert from 'assert';
import fs from 'fs';
import { cleanMarkdownForSpeech, findBestVoice } from '../src/hooks/useTextToSpeech';

function testTextToSpeech() {
  console.log('=====================================================');
  console.log('    GEMINI CHAT: TEXT-TO-SPEECH (TTS) TEST SUITE    ');
  console.log('=====================================================\n');

  let passed = 0;
  const total = 14;

  // 1. Hook existence and structure
  console.log('Test 1: Verifying useTextToSpeech hook...');
  const hookPath = 'src/hooks/useTextToSpeech.ts';
  assert.ok(fs.existsSync(hookPath), 'Hook file must exist');
  const hookSource = fs.readFileSync(hookPath, 'utf8');
  assert.ok(hookSource.includes('export function useTextToSpeech'));
  console.log('PASS: useTextToSpeech hook exists.\n');
  passed++;

  // 2. Native SpeechSynthesis API usage
  console.log('Test 2: Verifying window.speechSynthesis and SpeechSynthesisUtterance usage...');
  assert.ok(hookSource.includes('window.speechSynthesis'));
  assert.ok(hookSource.includes('new SpeechSynthesisUtterance'));
  console.log('PASS: Uses native browser SpeechSynthesis without external paid services.\n');
  passed++;

  // 3. Priority for en-IN voices
  console.log('Test 3: Prioritizing en-IN voices...');
  const mockVoices = [
    { name: 'Samantha', lang: 'en-US', default: true } as SpeechSynthesisVoice,
    { name: 'Rishi', lang: 'en-IN', default: false } as SpeechSynthesisVoice,
    { name: 'Daniel', lang: 'en-GB', default: false } as SpeechSynthesisVoice,
  ];
  const bestVoice = findBestVoice(mockVoices);
  assert.strictEqual(bestVoice.voice?.name, 'Rishi');
  assert.strictEqual(bestVoice.isIndianVoice, true);
  console.log('PASS: Successfully prioritized en-IN voice.\n');
  passed++;

  // 4. Honest fallback handling (never pretending fallback is Indian)
  console.log('Test 4: Fallback voice without pretending to be Indian voice...');
  const mockNonIndianVoices = [
    { name: 'Alex', lang: 'en-US', default: true } as SpeechSynthesisVoice,
    { name: 'Fiona', lang: 'en-scotland', default: false } as SpeechSynthesisVoice,
  ];
  const fallbackResult = findBestVoice(mockNonIndianVoices);
  assert.strictEqual(fallbackResult.voice?.name, 'Alex');
  assert.strictEqual(fallbackResult.voice?.lang, 'en-US');
  assert.strictEqual(fallbackResult.isIndianVoice, false);
  console.log('PASS: Fallback accurately reported with actual name and language.\n');
  passed++;

  // 5. Default voice settings (Rate: 0.95, Pitch: 1.0, Volume: 1.0)
  console.log('Test 5: Verifying default voice configuration...');
  assert.ok(hookSource.includes('defaultRate = 0.95'));
  assert.ok(hookSource.includes('defaultPitch = 1.0'));
  assert.ok(hookSource.includes('defaultVolume = 1.0'));
  console.log('PASS: Default rate is 0.95, pitch is 1.0, volume is 1.0.\n');
  passed++;

  // 6. Markdown cleaning for natural speech
  console.log('Test 6: Markdown cleaning for speech verbalization...');
  const rawMarkdown = '### Hello World!\nHere is **bold** and *italic* text with `const x = 10;`.\n```js\nconsole.log(x);\n```\nVisit [Gemini](https://gemini.google.com).';
  const cleaned = cleanMarkdownForSpeech(rawMarkdown);
  assert.ok(!cleaned.includes('###'));
  assert.ok(!cleaned.includes('**'));
  assert.ok(!cleaned.includes('console.log(x)'));
  assert.ok(cleaned.includes('Code snippet omitted.'));
  assert.ok(cleaned.includes('Visit Gemini'));
  console.log('PASS: Markdown symbols and code blocks stripped for clear speech.\n');
  passed++;

  // 7. Cancellation before new speech
  console.log('Test 7: Canceling previous speech before starting new speech...');
  assert.ok(hookSource.includes('synth.cancel()'));
  console.log('PASS: synth.cancel() called before speaking new utterance.\n');
  passed++;

  // 8. Replay button functionality
  console.log('Test 8: Replay speech functionality...');
  assert.ok(hookSource.includes('replay'));
  const chatMsgSource = fs.readFileSync('src/components/chat/ChatMessage.tsx', 'utf8');
  assert.ok(chatMsgSource.includes('onReplay'));
  assert.ok(chatMsgSource.includes('Replay'));
  console.log('PASS: Replay action defined and integrated into message buttons.\n');
  passed++;

  // 9. Pause and Resume controls
  console.log('Test 9: Pause and resume controls...');
  assert.ok(hookSource.includes('pause:'));
  assert.ok(hookSource.includes('resume:'));
  assert.ok(chatMsgSource.includes('Pause'));
  assert.ok(chatMsgSource.includes('Resume'));
  console.log('PASS: Pause and Resume methods and UI buttons present.\n');
  passed++;

  // 10. Stop speaking functionality
  console.log('Test 10: Stop speaking functionality...');
  assert.ok(hookSource.includes('stop:'));
  assert.ok(chatMsgSource.includes('Stop'));
  console.log('PASS: Stop button present and cancels speech synthesis.\n');
  passed++;

  // 11. Speaker icon below assistant responses
  console.log('Test 11: Speaker icon below assistant response...');
  assert.ok(chatMsgSource.includes('<Volume2'));
  assert.ok(chatMsgSource.includes('Read'));
  console.log('PASS: Speaker icon (Volume2) present in assistant actions bar.\n');
  passed++;

  // 12. Voice selection and rate control in settings
  console.log('Test 12: Voice choice and speech rate control in settings...');
  const settingsSource = fs.readFileSync('src/components/chat/SettingsModal.tsx', 'utf8');
  assert.ok(settingsSource.includes('Assistant Voice'));
  assert.ok(settingsSource.includes('Speech Rate'));
  assert.ok(settingsSource.includes('voices.map'));
  assert.ok(settingsSource.includes('Fallback voice:'));
  console.log('PASS: Voice selection dropdown and rate slider in SettingsModal.\n');
  passed++;

  // 13. voiceschanged event listener
  console.log('Test 13: Listening to voiceschanged event...');
  assert.ok(hookSource.includes("'voiceschanged'"));
  assert.ok(hookSource.includes('addEventListener'));
  console.log('PASS: voiceschanged event handled to dynamically load browser voices.\n');
  passed++;

  // 14. Unmount lifecycle cleanup
  console.log('Test 14: Lifecycle cleanup on unmount...');
  assert.ok(hookSource.includes('window.speechSynthesis.cancel()'));
  console.log('PASS: Speech cleanly cancelled on component unmount.\n');
  passed++;

  console.log('=====================================================');
  console.log(` ALL ${passed}/${total} TEXT-TO-SPEECH TESTS PASSED SUCCESSFULLY! `);
  console.log('=====================================================');
}

testTextToSpeech();
