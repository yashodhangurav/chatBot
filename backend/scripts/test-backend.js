import assert from 'node:assert';
import http from 'node:http';
import { connectDB, disconnectDB } from '../src/config/database.js';
import { createApp } from '../src/app.js';
import {
  Conversation,
  Message,
  PasswordResetToken,
  Session,
  User,
} from '../src/models/index.js';
import { verifyPassword } from '../src/utils/password.js';
import { hashOpaqueToken, SESSION_COOKIE_NAME } from '../src/utils/tokens.js';

function extractCookie(res) {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) {
    throw new Error(`Missing ${SESSION_COOKIE_NAME} cookie in Set-Cookie header.`);
  }
  return `${SESSION_COOKIE_NAME}=${match[1]}`;
}

async function readStreamText(res) {
  assert.ok(res.body, 'Expected stream body');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return text;
}

async function readNdjsonEvents(res) {
  const raw = await readStreamText(res);
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

async function runTests() {
  console.log('================================================================');
  console.log(' YINDRA EXPRESS BACKEND: COMPLETE VERIFICATION SUITE            ');
  console.log('================================================================\n');

  await connectDB();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const createdUserIds = [];

  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const userAEmail = `express_a_${suffix}@yindra.test`;
  const userBEmail = `express_b_${suffix}@yindra.test`;
  const passA = 'ExpressStrongA!1234';
  const passANew = 'ExpressUpdatedA!5678';
  const passB = 'ExpressStrongB!1234';

  const originHeaders = {
    Origin: 'http://localhost:3000',
    'Content-Type': 'application/json',
  };

  try {
    // 1. Health check & CORS preflight
    console.log('Test 1: Health endpoint & strict CORS + CSRF protection...');
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.strictEqual(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.status, 'ok');
    assert.strictEqual(healthJson.database.status, 'connected');

    const corsRes = await fetch(`${baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST' },
    });
    assert.strictEqual(corsRes.headers.get('access-control-allow-origin'), 'http://localhost:3000');
    assert.strictEqual(corsRes.headers.get('access-control-allow-credentials'), 'true');

    const evilCsrfRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userAEmail, password: passA }),
    });
    assert.strictEqual(evilCsrfRes.status, 403);
    console.log('PASS: Health ok, CORS allows localhost:3000 with credentials, untrusted origin rejected.');

    // 2. Register, duplicate prevent, weak password & role escalation check
    console.log('\nTest 2: Registration, password hashing, duplicate check & privilege block...');
    const weakReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ name: 'Weak', email: userAEmail, password: '123' }),
    });
    assert.strictEqual(weakReg.status, 400);

    const regA = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({
        name: 'Express User Alpha',
        email: userAEmail,
        password: passA,
        role: 'admin',
      }),
    });
    assert.strictEqual(regA.status, 201);
    const regAData = await regA.json();
    assert.strictEqual(regAData.user.role, 'user');
    assert.strictEqual(regAData.user.passwordHash, undefined);
    const userAId = regAData.user.id;
    createdUserIds.push(userAId);
    let cookieA = extractCookie(regA);

    const dbUserA = await User.findById(userAId).select('+passwordHash').lean();
    assert.ok(dbUserA && dbUserA.passwordHash !== passA);
    assert.strictEqual(await verifyPassword(passA, dbUserA.passwordHash), true);

    const dupReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ name: 'Dup', email: userAEmail.toUpperCase(), password: passA }),
    });
    assert.strictEqual(dupReg.status, 409);
    console.log('PASS: Registration, hashing, duplicate rejection, and privilege defense verified.');

    // 3. Login, NoSQL injection, wrong password, logout revocation
    console.log('\nTest 3: Login, wrong password, NoSQL defense & logout revocation...');
    const nosqlLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ email: { $ne: null }, password: { $gt: '' } }),
    });
    assert.strictEqual(nosqlLogin.status, 400);

    const wrongLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ email: userAEmail, password: 'WrongPassword!123' }),
    });
    assert.strictEqual(wrongLogin.status, 401);

    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { ...originHeaders, Cookie: cookieA },
    });
    assert.strictEqual(logoutRes.status, 200);
    const revokedMe = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: cookieA } });
    assert.strictEqual(revokedMe.status, 401);

    const relogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ email: userAEmail, password: passA }),
    });
    assert.strictEqual(relogin.status, 200);
    cookieA = extractCookie(relogin);
    console.log('PASS: Login, NoSQL injection guard, and server session revocation verified.');

    // 4. Unauthenticated access checks
    console.log('\nTest 4: Unauthenticated 401 rejection on protected routes...');
    for (const [method, endpoint] of [
      ['GET', '/auth/me'],
      ['GET', '/conversations'],
      ['GET', '/models'],
      ['GET', '/workspace'],
      ['GET', '/users/profile'],
      ['POST', '/chat'],
      ['POST', '/agent'],
    ]) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: originHeaders,
        body: method === 'POST' ? JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }) : undefined,
      });
      assert.strictEqual(r.status, 401, `Expected 401 for ${method} ${endpoint}, got ${r.status}`);
    }
    console.log('PASS: All protected Express routes enforce authentication (401).');

    // 5. Models, Workspace, Conversation creation, Live Groq Streaming + DB Persistence
    console.log('\nTest 5: Models, workspace, live /api/chat streaming & MongoDB persistence...');
    const modelsRes = await fetch(`${baseUrl}/models`, { headers: { Cookie: cookieA } });
    assert.strictEqual(modelsRes.status, 200);
    const modelsJson = await modelsRes.json();
    assert.strictEqual(modelsJson.models.length, 3);

    const wsRes = await fetch(`${baseUrl}/workspace`, { headers: { Cookie: cookieA } });
    assert.strictEqual(wsRes.status, 200);
    const wsJson = await wsRes.json();
    assert.ok(Array.isArray(wsJson.tools) && wsJson.tools.includes('read_file'));

    const convRes = await fetch(`${baseUrl}/conversations`, {
      method: 'POST',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({ title: 'New Chat', provider: 'groq', model: process.env.GROQ_MODEL }),
    });
    assert.strictEqual(convRes.status, 201);
    const conv1Id = (await convRes.json()).conversation.id;

    const chatRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({
        conversationId: conv1Id,
        provider: 'groq',
        model: process.env.GROQ_MODEL,
        messages: [{ role: 'user', content: 'Respond cleanly with one short sentence containing EXPRESS_OK.' }],
      }),
    });
    assert.strictEqual(chatRes.status, 200);
    const streamedReply = await readStreamText(chatRes);
    assert.ok(streamedReply.trim().length > 0);

    const reloadedConv = await (
      await fetch(`${baseUrl}/conversations/${conv1Id}`, { headers: { Cookie: cookieA } })
    ).json();
    assert.strictEqual(reloadedConv.messages.length, 2);
    assert.strictEqual(reloadedConv.messages[0].role, 'user');
    assert.strictEqual(reloadedConv.messages[1].role, 'assistant');
    assert.notStrictEqual(reloadedConv.conversation.title, 'New Chat');
    console.log('PASS: Live Groq stream + MongoDB conversation/message persistence verified.');

    // 6. Gemini check & Live Groq Agent endpoint check
    console.log('\nTest 6: Google Gemini /api/chat & Groq /api/agent endpoint verification...');
    const gemRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({
        provider: 'gemini',
        model: process.env.GEMINI_MODEL,
        saveMessages: false,
        messages: [{ role: 'user', content: 'Reply with only: GEMINI_EXPRESS_OK' }],
      }),
    });
    assert.ok(gemRes.status === 200 || gemRes.status === 429, `Unexpected Gemini status ${gemRes.status}`);
    if (gemRes.status === 200) {
      const gemText = await readStreamText(gemRes);
      assert.ok(gemText.trim().length > 0);
      console.log('  Gemini streamed:', gemText.trim().slice(0, 60));
    } else {
      console.log('  Gemini hit quota (429) cleanly handled.');
    }

    const agentRes = await fetch(`${baseUrl}/agent`, {
      method: 'POST',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({
        provider: 'groq',
        model: process.env.GROQ_MODEL,
        saveMessages: false,
        messages: [
          {
            role: 'user',
            content: 'Reply in one short sentence telling me what files are listed in top-level workspace without editing anything.',
          },
        ],
      }),
    });
    assert.strictEqual(agentRes.status, 200);
    const agentEvents = await readNdjsonEvents(agentRes);
    assert.ok(agentEvents.some((e) => e.type === 'run_started'));
    assert.ok(agentEvents.some((e) => e.type === 'done'));
    console.log('PASS: Gemini & Express Agent NDJSON streaming verified.');

    // 7. User B isolation + rename/search/archive/pagination + delete cascade
    console.log('\nTest 7: Cross-user isolation, search/archive/pagination & delete cascade...');
    const regB = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ name: 'Beta User', email: userBEmail, password: passB }),
    });
    assert.strictEqual(regB.status, 201);
    const userBId = (await regB.json()).user.id;
    createdUserIds.push(userBId);
    const cookieB = extractCookie(regB);

    const bReadA = await fetch(`${baseUrl}/conversations/${conv1Id}`, { headers: { Cookie: cookieB } });
    const bDelA = await fetch(`${baseUrl}/conversations/${conv1Id}`, {
      method: 'DELETE',
      headers: { ...originHeaders, Cookie: cookieB },
    });
    assert.strictEqual(bReadA.status, 403);
    assert.strictEqual(bDelA.status, 403);

    const patchA = await fetch(`${baseUrl}/conversations/${conv1Id}`, {
      method: 'PATCH',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({ title: 'Renamed Express Thread', isArchived: true }),
    });
    assert.strictEqual(patchA.status, 200);
    const searchArchived = await (
      await fetch(`${baseUrl}/conversations?archived=true&search=Renamed`, {
        headers: { Cookie: cookieA },
      })
    ).json();
    assert.strictEqual(searchArchived.conversations.length, 1);

    const delConvRes = await fetch(`${baseUrl}/conversations/${conv1Id}`, {
      method: 'DELETE',
      headers: { ...originHeaders, Cookie: cookieA },
    });
    assert.strictEqual(delConvRes.status, 200);
    assert.strictEqual(await Message.countDocuments({ conversationId: conv1Id }), 0);
    console.log('PASS: Cross-user isolation, search, rename, archive, and delete cascade verified.');

    // 8. Profile preferences, expired session, reset password, cascade account delete, DB disconnect 503
    console.log('\nTest 8: Profile persistence, session expiry, password reset, account delete & DB 503...');
    const prefRes = await fetch(`${baseUrl}/users/profile`, {
      method: 'PATCH',
      headers: { ...originHeaders, Cookie: cookieA },
      body: JSON.stringify({
        preferences: {
          preferredProvider: 'groq',
          preferredModel: process.env.GROQ_MODEL,
          theme: 'dark',
        },
      }),
    });
    assert.strictEqual(prefRes.status, 200);
    const prefCheck = await (await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: cookieA } })).json();
    assert.strictEqual(prefCheck.user.preferences.preferredProvider, 'groq');
    assert.strictEqual(prefCheck.user.preferences.theme, 'dark');

    await Session.updateMany({ userId: userAId }, { $set: { expiresAt: new Date(Date.now() - 10_000) } });
    const expiredRes = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: cookieA } });
    assert.strictEqual(expiredRes.status, 401);

    const rawReset = 'b'.repeat(64);
    await PasswordResetToken.create({
      userId: userAId,
      tokenHash: hashOpaqueToken(rawReset),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const resetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ token: rawReset, password: passANew }),
    });
    assert.strictEqual(resetRes.status, 200);

    const loginNew = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: originHeaders,
      body: JSON.stringify({ email: userAEmail, password: passANew }),
    });
    assert.strictEqual(loginNew.status, 200);
    const cookieANew = extractCookie(loginNew);

    const delAcct = await fetch(`${baseUrl}/users/account`, {
      method: 'DELETE',
      headers: { ...originHeaders, Cookie: cookieANew },
      body: JSON.stringify({ password: passANew, confirmation: 'DELETE' }),
    });
    assert.strictEqual(delAcct.status, 200);
    assert.strictEqual(await User.findById(userAId), null);

    // DB disconnect simulation
    const savedUri = process.env.MONGODB_URI;
    try {
      await disconnectDB();
      process.env.MONGODB_URI = '';
      const degraded = await fetch(`${baseUrl}/health`);
      assert.strictEqual(degraded.status, 503);
      const auth503 = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: cookieB } });
      assert.strictEqual(auth503.status, 503);
    } finally {
      process.env.MONGODB_URI = savedUri;
      await connectDB();
    }
    const recovered = await fetch(`${baseUrl}/health`);
    assert.strictEqual(recovered.status, 200);
    console.log('PASS: Preferences, expiry, password reset, account delete, and DB 503 verified.');

    console.log('\n================================================================');
    console.log(' ALL EXPRESS BACKEND VERIFICATION TESTS PASSED SUCCESSFULLY!     ');
    console.log('================================================================\n');
  } finally {
    server.close();
    await connectDB().catch(() => {});
    for (const uid of createdUserIds) {
      await Promise.all([
        Message.deleteMany({ userId: uid }),
        Conversation.deleteMany({ userId: uid }),
        Session.deleteMany({ userId: uid }),
        PasswordResetToken.deleteMany({ userId: uid }),
        User.deleteOne({ _id: uid }),
      ]).catch(() => {});
    }
    await disconnectDB().catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('\nBACKEND TEST FAILED:', err);
  process.exit(1);
});
