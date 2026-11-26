# YINDRA — AI Programming Assistant

Monorepo layout separating the Next.js App Router frontend and independent Express.js + MongoDB Atlas backend while preserving Git history cleanly.

## Architecture

```text
chatbot/
├── frontend/          # Next.js 16 + TypeScript + Tailwind CSS UI (http://localhost:3000)
└── backend/           # Express.js + Mongoose + MongoDB Atlas API (http://localhost:5000)
```

## Independent Setup & Startup

### 1. Backend (`http://localhost:5000`)

```bash
cd backend
cp .env.example .env   # Configure MONGODB_URI, SESSION_SECRET, and AI keys
npm install
npm run dev            # Runs Express server on port 5000
```

### 2. Frontend (`http://localhost:3000`)

```bash
cd frontend
cp .env.example .env.local   # Sets NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm install
npm run dev                  # Runs Next.js app on port 3000
```

## Verification

- Backend tests: `cd backend && npm test`
- Frontend checks: `cd frontend && npx tsc --noEmit && npm run lint && npm run build`
