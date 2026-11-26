export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'API endpoint not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON payload in request body.' });
  }

  if (err?.message && err.message.startsWith('CORS policy:')) {
    return res.status(403).json({ error: err.message });
  }

  const rawMsg = err instanceof Error ? err.message : 'An unexpected server error occurred.';
  const lower = rawMsg.toLowerCase();
  const isDbError = lower.includes('database') || lower.includes('mongodb');

  if (process.env.NODE_ENV !== 'test') {
    console.error('[Backend Error]', rawMsg);
  }

  return res.status(isDbError ? 503 : err?.status || 500).json({
    error: isDbError ? 'Database service temporarily unavailable.' : rawMsg,
  });
}
