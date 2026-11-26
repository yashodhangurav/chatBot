import mongoose from 'mongoose';

const cache = globalThis.__yindraBackendMongoose ?? {
  conn: null,
  promise: null,
  listenersAttached: false,
  lastError: null,
  connectedAt: null,
};

globalThis.__yindraBackendMongoose = cache;

function getMongoUri() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in environment variables.');
  }
  return uri;
}

export function redactConnectionError(error) {
  const raw = error instanceof Error ? error.message : 'Database connection failure.';
  return raw.replace(/mongodb(?:\+srv)?:\/\/[^@\s]+@/gi, 'mongodb://<redacted>@');
}

function attachConnectionMonitoring() {
  if (cache.listenersAttached) return;
  cache.listenersAttached = true;

  const connection = mongoose.connection;

  connection.on('connected', () => {
    cache.lastError = null;
    cache.connectedAt = new Date().toISOString();
    if (process.env.NODE_ENV !== 'test') {
      console.info('[DB] MongoDB Atlas connected.');
    }
  });

  connection.on('reconnected', () => {
    cache.lastError = null;
    cache.connectedAt = new Date().toISOString();
    console.info('[DB] MongoDB Atlas reconnected.');
  });

  connection.on('disconnected', () => {
    cache.conn = null;
    cache.promise = null;
    console.warn('[DB] MongoDB Atlas disconnected.');
  });

  connection.on('error', (err) => {
    const safeMsg = redactConnectionError(err);
    cache.lastError = safeMsg;
    cache.conn = null;
    cache.promise = null;
    console.error('[DB] MongoDB connection error:', safeMsg);
  });
}

function mapReadyState(code) {
  switch (code) {
    case 0:
      return 'disconnected';
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'uninitialized';
  }
}

export async function connectDB() {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  attachConnectionMonitoring();

  if (!cache.promise) {
    const uri = getMongoUri();
    const isProduction = process.env.NODE_ENV === 'production';

    mongoose.set('strictQuery', true);

    cache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: isProduction ? 20 : 10,
        minPoolSize: isProduction ? 5 : 1,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
        heartbeatFrequencyMS: 10000,
        retryWrites: true,
      })
      .then((instance) => {
        cache.conn = instance;
        cache.lastError = null;
        cache.connectedAt = new Date().toISOString();
        return instance;
      })
      .catch((err) => {
        cache.conn = null;
        cache.promise = null;
        const safeMsg = redactConnectionError(err);
        cache.lastError = safeMsg;
        throw new Error(`Unable to connect to database: ${safeMsg}`);
      });
  }

  return cache.promise;
}

export async function getDatabaseHealth(attemptConnect = false) {
  if (attemptConnect && mongoose.connection.readyState !== 1) {
    try {
      await connectDB();
    } catch (err) {
      return {
        status: 'error',
        readyState: mapReadyState(mongoose.connection.readyState),
        lastError: redactConnectionError(err),
        connectedAt: cache.connectedAt,
        host: null,
        databaseName: null,
      };
    }
  }

  const readyState = mapReadyState(mongoose.connection.readyState);
  let status = 'disconnected';
  if (readyState === 'connected') {
    status = 'connected';
  } else if (readyState === 'connecting') {
    status = 'connecting';
  } else if (cache.lastError) {
    status = 'error';
  }

  return {
    status,
    readyState,
    lastError: cache.lastError,
    connectedAt: cache.connectedAt,
    host: mongoose.connection.readyState === 1 ? mongoose.connection.host || null : null,
    databaseName: mongoose.connection.readyState === 1 ? mongoose.connection.name || null : null,
  };
}

export async function disconnectDB() {
  cache.promise = null;
  cache.conn = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
