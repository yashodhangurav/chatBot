import { getDatabaseHealth } from '../config/database.js';

export async function getHealth(_req, res) {
  const db = await getDatabaseHealth(true);
  const healthy = db.status === 'connected';

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    service: 'yindra-backend',
    database: {
      status: db.status,
      readyState: db.readyState,
      databaseName: db.databaseName,
      connectedAt: db.connectedAt,
      error: db.lastError,
    },
  });
}
