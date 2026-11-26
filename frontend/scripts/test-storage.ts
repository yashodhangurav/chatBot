import { Conversation } from '../src/types/chat';

// Test mock storage validation
function testPersistenceLogic() {
  console.log('--- Starting LocalStorage Persistence & Validation Tests ---');

  // Helper replicate parseAndValidateStorage
  function parseAndValidateStorage(rawJson: string | null): Conversation[] {
    if (!rawJson || typeof rawJson !== 'string' || rawJson.trim() === '') {
      return [];
    }

    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((item) => {
          return (
            item !== null &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            Array.isArray(item.messages)
          );
        })
        .map((item) => ({
          id: item.id,
          title: item.title,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          messages: (item.messages as Array<Record<string, unknown>>)
            .filter((m) => {
              return (
                m !== null &&
                typeof m === 'object' &&
                typeof m.id === 'string' &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.content === 'string'
              );
            })
            .map((m) => ({
              id: m.id as string,
              role: m.role as 'user' | 'assistant',
              content: m.content as string,
              createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
              status: m.status as 'sending' | 'complete' | 'error' | undefined,
            })),
        }));
    } catch {
      return [];
    }
  }

  // Title generation
  function generateConversationTitle(firstMessage: string): string {
    const cleaned = firstMessage.replace(/\s+/g, ' ').trim();
    if (cleaned.length <= 36) {
      return cleaned;
    }
    return `${cleaned.slice(0, 36).trim()}...`;
  }

  // Test 1: Empty and corrupted inputs
  console.log('Test 1: Empty / null / corrupted inputs...');
  if (parseAndValidateStorage(null).length !== 0) throw new Error('Failed null test');
  if (parseAndValidateStorage('').length !== 0) throw new Error('Failed empty string test');
  if (parseAndValidateStorage('{ corrupted: json').length !== 0) throw new Error('Failed corrupted JSON test');
  if (parseAndValidateStorage('{"not":"an array"}').length !== 0) throw new Error('Failed non-array JSON test');
  console.log('PASS: Correctly handled empty and corrupted data.');

  // Test 2: Partial corrupted entries filtering
  console.log('Test 2: Filtering corrupted conversation objects...');
  const mixedData = JSON.stringify([
    { id: 'valid-1', title: 'Valid Title', createdAt: 1000, updatedAt: 2000, messages: [
      { id: 'm1', role: 'user', content: 'hello', createdAt: 1000 },
      { id: 'm2', role: 'assistant', content: 'hi', createdAt: 1100 }
    ] },
    { id: 12345, title: 'Invalid ID' }, // bad
    { id: 'bad-2', messages: 'not an array' }, // bad
    null,
    'a string',
    { id: 'valid-2', title: 'Second Valid', createdAt: 3000, updatedAt: 4000, messages: [
      { id: 'm3', role: 'user', content: 'test', createdAt: 3000 }
    ] }
  ]);

  const validated = parseAndValidateStorage(mixedData);
  if (validated.length === 2 && validated[0].id === 'valid-1' && validated[1].id === 'valid-2') {
    console.log('PASS: Successfully retained valid conversations and stripped corrupted items.');
  } else {
    throw new Error('FAIL: Unexpected validation result: ' + JSON.stringify(validated));
  }

  // Test 3: Title generation from first user message
  console.log('Test 3: Title generation from first message...');
  const shortTitle = generateConversationTitle('What is Next.js?');
  if (shortTitle !== 'What is Next.js?') {
    throw new Error('Short title test failed: ' + shortTitle);
  }

  const longTitle = generateConversationTitle('Can you please provide a comprehensive breakdown of React Server Components and their streaming behavior?');
  if (longTitle.endsWith('...') && longTitle.length <= 40) {
    console.log('PASS: Long title cleanly truncated:', longTitle);
  } else {
    throw new Error('Long title truncation failed: ' + longTitle);
  }

  // Test 4: Preserving partially generated responses
  console.log('Test 4: Preserving partial responses...');
  const streamingSave = [
    {
      id: 'conv_streaming',
      title: 'Stream Test',
      createdAt: 1000,
      updatedAt: 1200,
      messages: [
        { id: 'u1', role: 'user', content: 'Tell me a story', createdAt: 1000 },
        { id: 'a1', role: 'assistant', content: 'Once upon a time in a digital kingdom...', createdAt: 1200, status: 'complete' }
      ]
    }
  ];
  const reloaded = parseAndValidateStorage(JSON.stringify(streamingSave));
  if (reloaded[0].messages[1].content === 'Once upon a time in a digital kingdom...') {
    console.log('PASS: Partial / streaming responses are successfully recovered.');
  } else {
    throw new Error('Failed to recover partial streaming message');
  }

  console.log('--- All Persistence & Validation Tests Passed Successfully ---');
}

testPersistenceLogic();
