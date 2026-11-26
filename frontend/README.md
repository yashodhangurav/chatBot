# YINDRA

A minimal, developer-focused multi-model AI programming assistant built with Next.js App Router, TypeScript, Tailwind CSS, and native Web Speech APIs.

---

## Features

- **Multi-Model AI Integration**:
  - **Google Gemini** (Cloud AI · Google) via official `@google/genai` SDK.
  - **Groq** (Fast Cloud AI · Groq) via high-speed inference streaming.
  - **Gamma 3.1B** (`gamma3:1b` · Local AI · Ollama) via local `http://localhost:11434/api/chat` streaming.
- **Dynamic Model Switching & Availability**:
  - ChatGPT-style model selector inside the message composer.
  - Live availability indicators (Available `#10A37F`, Offline, Not configured) fetched dynamically from `/api/models`.
  - Per-conversation model memory and response attribution (`Gemini`, `Groq`, `Gamma 3.1B · Local`).
- **ChatGPT-Inspired Programming UI**:
  - Monochrome geometric branding and neutral developer palette (`#212121`, `#171717`, `#303030` dark / `#FFFFFF`, `#F9F9F9`, `#F4F4F4` light with `#10A37F` accent).
  - `Inter` interface typography and `JetBrains Mono` syntax-highlighted code blocks with copy code buttons and language labels.
- **Voice Input, TTS & Dedicated Voice Mode**:
  - Hindi (`hi-IN`) & Indian English (`en-IN`) speech recognition with `useSpeechRecognition`.
  - Browser SpeechSynthesis (`useTextToSpeech`) with Indian English priority and speed controls.
  - Full-screen Voice Mode overlay with circular waveform indicators.
- **Local Conversation Persistence**: Full multi-chat history stored in browser `localStorage`.

---

## Architecture Overview

```text
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts              # Unified streaming handler (validates provider & model)
│   │   └── models/route.ts            # Dynamic backend availability & model configuration
│   ├── globals.css                    # Programming color tokens & syntax highlighting
│   └── layout.tsx                     # Inter & JetBrains Mono fonts, metadata & favicon
├── lib/
│   ├── gemini.ts                      # Core Gemini SDK client & retry logic
│   └── services/ai/
│       ├── models.ts                  # Strict backend model whitelist & config resolvers
│       ├── gemini.service.ts          # Google Gemini stream service
│       ├── groq.service.ts            # Groq SSE streaming service
│       ├── ollama.service.ts          # Ollama NDJSON streaming & availability check
│       └── aiProvider.service.ts      # Unified AI provider dispatcher
├── components/
│   ├── chat/
│   │   ├── ChatInput.tsx              # Composer with ModelSelector, voice & send controls
│   │   ├── ChatLayout.tsx             # Sidebar + chat window coordinator
│   │   ├── ChatMessage.tsx            # Message bubbles, actions & model attribution
│   │   ├── ChatSidebar.tsx            # History management & monochrome YINDRA header
│   │   ├── ChatWindow.tsx             # Header, message scroll area, Voice Mode overlay
│   │   ├── CodeBlock.tsx              # JetBrains Mono Prism code block with copy button
│   │   ├── EmptyState.tsx             # Programming prompt starters
│   │   ├── ModelSelector.tsx          # Dynamic ChatGPT-style model dropdown
│   │   ├── SettingsModal.tsx          # Provider status, TTS & data settings
│   │   └── VoiceModeOverlay.tsx       # Dedicated Hindi/English Voice Mode UI
│   └── ui/
│       └── YindraLogo.tsx             # Minimal monochrome geometric logo
└── hooks/
    ├── useChat.ts                     # Multi-model streaming, switching & persistence
    ├── useSpeechRecognition.ts        # Web Speech Recognition hook
    └── useTextToSpeech.ts             # Web SpeechSynthesis hook
```

---

## Running Locally (Ollama + YINDRA)

### 1. Prerequisites

- Node.js (v18.17+ or v20+)
- [Ollama](https://ollama.com/) installed locally with `gamma3:1b` available

### 2. Verify and Start Local Ollama

Verify that `gamma3:1b` is installed:

```bash
ollama list
```

Start the local Ollama server (default port `11434`):

```bash
ollama serve
```

### 3. Configure Environment Variables

Create `.env.local` in the root directory:

```env
# Google Gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash

# Groq
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-20b

# Ollama Local AI
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gamma3:1b
```

### 4. Install & Start YINDRA

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Deployment Compatibility & Limitations

- **Cloud Providers (Gemini & Groq)**: Deploy cleanly to Vercel, Railway, Render, Docker, or Node.js servers by configuring `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, and `GROQ_MODEL` in your hosting platform's environment settings. API keys stay strictly on the server.
- **Local Ollama (`gamma3:1b`) Limitation**: When YINDRA is deployed to a remote cloud server, `http://localhost:11434` refers to the remote container rather than a user's personal machine.
  - **Do not** expose your local Ollama instance directly to the public internet without authentication/TLS.
  - In production cloud deployments where no Ollama host is reachable at `OLLAMA_BASE_URL`, YINDRA's `/api/models` endpoint automatically marks **Gamma 3.1B** as **Offline** and keeps **Google Gemini** and **Groq** available without interrupting cloud usage.
  - To use Ollama alongside a hosted backend, run YINDRA on the same machine/private network (`localhost` or private VPN/tunnel) as Ollama and set `OLLAMA_BASE_URL` securely on the backend.
