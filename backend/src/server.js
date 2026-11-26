import './config/env.js';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/database.js';
import { envConfig } from './config/env.js';

const app = createApp();
const port = envConfig.port;

const server = app.listen(port, () => {
  console.info(
    `[YINDRA Backend] Express server listening on http://localhost:${port} (${envConfig.nodeEnv})`
  );
  connectDB().catch((err) => {
    console.warn(
      '[YINDRA Backend] Initial MongoDB connection warning:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  });
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(
      `[YINDRA Backend] Port ${port} is already in use. On macOS, AirPlay Receiver uses port 5000 by default — disable it in System Settings or set PORT=5001 in backend/.env and frontend/.env.local.`
    );
  } else {
    console.error('[YINDRA Backend] Server error:', err instanceof Error ? err.message : err);
  }
  process.exit(1);
});

async function shutdown(signal) {
  console.info(`[YINDRA Backend] Received ${signal}. Shutting down cleanly...`);
  server.close(async () => {
    await disconnectDB().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
