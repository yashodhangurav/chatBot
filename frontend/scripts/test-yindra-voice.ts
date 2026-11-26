import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('=== YINDRA DESIGN SYSTEM, HYDRATION, BRANDING & VOICE VERIFICATION ===\n');

// 1. BRANDING, OFFICIAL LOGO ASSETS & FAVICON VERIFICATIONS
console.log('Test 1: Verifying YINDRA metadata, Inter/JetBrains Mono fonts, and official owl favicon...');
const layoutCode = fs.readFileSync(path.join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
assert.ok(layoutCode.includes('YINDRA — AI Programming Assistant'), 'Layout title must reference YINDRA');
assert.ok(layoutCode.includes('Inter') && layoutCode.includes('JetBrains_Mono'), 'Must load Inter and JetBrains_Mono fonts');
assert.ok(layoutCode.includes('/images/yindra-favicon.png'), 'Favicon must reference /images/yindra-favicon.png');
assert.ok(layoutCode.includes('ThemeProvider'), 'RootLayout must wrap app in centralized ThemeProvider');
assert.ok(!layoutCode.includes('beforeInteractive'), 'Do not place next/script beforeInteractive inside React body');
assert.ok(fs.existsSync(path.join(process.cwd(), 'public/images/yindra-logo.png')), 'Official logo PNG must exist at public/images/yindra-logo.png');
assert.ok(fs.existsSync(path.join(process.cwd(), 'public/images/yindra-owl.png')), 'Square owl mark PNG must exist at public/images/yindra-owl.png');
assert.ok(fs.existsSync(path.join(process.cwd(), 'public/images/yindra-favicon.png')), 'Owl favicon PNG must exist');
assert.ok(fs.existsSync(path.join(process.cwd(), 'src/app/favicon.ico')), 'App favicon.ico must exist');
console.log('PASS: Metadata, typography, centralized ThemeProvider, and official PNG/ICO logo assets verified.');

console.log('\nTest 2: Verifying monochrome official YindraLogo and zero gradient logos...');
const logoCode = fs.readFileSync(path.join(process.cwd(), 'src/components/ui/YindraLogo.tsx'), 'utf8');
assert.ok(logoCode.includes('YINDRA'), 'Logo wordmark must be YINDRA');
assert.ok(logoCode.includes('/images/yindra-logo.png') && logoCode.includes('/images/yindra-owl.png'), 'YindraLogo must use official PNG assets');
assert.ok(!logoCode.includes('linearGradient') && !logoCode.includes('radialGradient'), 'Logo must be monochrome without gradients');
assert.ok(logoCode.includes('object-contain') && logoCode.includes('dark:invert'), 'Logo must preserve aspect ratio and dark mode legibility');
console.log('PASS: Official monochrome YINDRA logo verified.');

console.log('\nTest 3: Verifying YINDRA Design System files, tokens, Tailwind v4 dark variant & motion rules...');
assert.ok(fs.existsSync(path.join(process.cwd(), 'DESIGN_SYSTEM.md')), 'DESIGN_SYSTEM.md must exist');
const tokensCode = fs.readFileSync(path.join(process.cwd(), 'src/styles/design-tokens.css'), 'utf8');
for (const tokenHex of [
  '#212121',
  '#171717',
  '#262626',
  '#303030',
  '#3A3A3A',
  '#FFFFFF',
  '#F7F8FA',
  '#EEF0F3',
  '#F4F5F7',
  '#171B1D',
  '#585F62',
  '#A4AAF4',
  '#383DE7',
  '#7395E6',
  '#D93B43',
]) {
  assert.ok(tokensCode.includes(tokenHex), `Design token palette missing ${tokenHex}`);
}

const cssCode = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
assert.ok(cssCode.includes('@custom-variant dark'), 'Tailwind v4 custom dark variant required');
assert.ok(cssCode.includes('design-tokens.css'), 'globals.css must import centralized design-tokens.css');
assert.ok(cssCode.includes('prefers-reduced-motion: reduce'), 'Reduced-motion accessibility support required');
assert.ok(cssCode.includes('yindra-fade-up') && cssCode.includes('yindra-dot-pulse'), 'Apple-inspired subtle keyframes required');
console.log('PASS: Exact dark/light palette tokens, keyframes, dark variant, and reduced-motion verified.');

console.log('\nTest 4: Verifying EmptyState programming theme, CodeBlock dual theme, and ChatInput placeholder...');
const emptyStateCode = fs.readFileSync(path.join(process.cwd(), 'src/components/chat/EmptyState.tsx'), 'utf8');
assert.ok(emptyStateCode.includes('YINDRA'), 'EmptyState must reference YINDRA');
assert.ok(emptyStateCode.includes('What are we building today?'), 'EmptyState heading must match');
assert.ok(emptyStateCode.includes('Explain a programming concept.') && emptyStateCode.includes('Debug my code.'), 'EmptyState must include clean programming suggestions');

const codeBlockCode = fs.readFileSync(path.join(process.cwd(), 'src/components/chat/CodeBlock.tsx'), 'utf8');
assert.ok(codeBlockCode.includes('var(--code-bg)') && codeBlockCode.includes('var(--code-header-bg)'), 'CodeBlock must use dual-theme CSS variables');

const chatInputCode = fs.readFileSync(path.join(process.cwd(), 'src/components/chat/ChatInput.tsx'), 'utf8');
assert.ok(chatInputCode.includes('Ask YINDRA anything about programming...'), 'Placeholder must match specification');
assert.ok(chatInputCode.includes('ModelSelector'), 'ChatInput must embed ModelSelector');
assert.ok(chatInputCode.includes('onOpenVoiceMode'), 'ChatInput must support Voice Mode');
console.log('PASS: EmptyState, dual-theme CodeBlock, placeholder, and ChatInput composer verified.');

// 2. VOICE MODE VERIFICATIONS
console.log('\nTest 5: Verifying Voice Mode Overlay features & visual states...');
const voiceOverlayCode = fs.readFileSync(path.join(process.cwd(), 'src/components/chat/VoiceModeOverlay.tsx'), 'utf8');
assert.ok(voiceOverlayCode.includes('handleCentralMicClick'), 'Large centered microphone button');
assert.ok(voiceOverlayCode.includes('animate-voice-ripple-1'), 'Minimal circular waveform animation');
assert.ok(voiceOverlayCode.includes('Listening in'), 'Listening indicator');
assert.ok(voiceOverlayCode.includes('processing your request'), 'Processing indicator');
assert.ok(voiceOverlayCode.includes('YINDRA is speaking'), 'Speaking indicator');
assert.ok(voiceOverlayCode.includes('Stop Conversation'), 'Stop conversation button');
assert.ok(voiceOverlayCode.includes('Exit Voice Mode'), 'Exit voice mode button');
assert.ok(voiceOverlayCode.includes('You said:'), 'Recognized speech transcript');
assert.ok(voiceOverlayCode.includes('YINDRA:'), 'Response text display');
assert.ok(voiceOverlayCode.includes('Hindi (India)'), 'Hindi language indicator');
console.log('PASS: All Voice Mode features and visual states verified.');

console.log('\nTest 6: Verifying zero emojis across entire codebase...');
const emojiRegex = /[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u;
function scanFilesForEmoji(dir: string): string[] {
  let matched: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.next') {
        matched = matched.concat(scanFilesForEmoji(fullPath));
      }
    } else if (/\.(tsx?|jsx?|json|css|md)$/.test(entry.name)) {
      const text = fs.readFileSync(fullPath, 'utf8');
      if (emojiRegex.test(text)) {
        matched.push(fullPath);
      }
    }
  }
  return matched;
}

const emojiMatches = scanFilesForEmoji(path.join(process.cwd(), 'src'));
assert.strictEqual(emojiMatches.length, 0, `Zero emojis allowed! Found in: ${emojiMatches.join(', ')}`);
console.log('PASS: 0 emojis found in src directory.');

console.log('\n=== ALL YINDRA DESIGN SYSTEM, BRANDING & VOICE TESTS PASSED ===\n');
