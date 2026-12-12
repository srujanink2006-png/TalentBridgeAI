
import 'dotenv/config';

import dns from 'node:dns';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { isIP } from 'node:net';

import authRoutes from './src/routes/auth.js';
import jobRoutes from './src/routes/jobs.js';
import applicationRoutes from './src/routes/applications.js';
import profileRoutes from './src/routes/profile.js';
import aiRoutes from './src/routes/ai.js';
import adminRoutes from './src/routes/admin.js';
import reportRoutes from './src/routes/reports.js';
import notificationRoutes from './src/routes/notifications.js';

const app = express();

const isProduction = process.env.NODE_ENV === 'production';

// Environment configuration
if (!process.env.MONGODB_URI) {
  if (isProduction) {
    console.error('MONGODB_URI is required in production.');
    process.exit(1);
  }

  process.env.MONGODB_URI =
    'mongodb://127.0.0.1:27017/talentbridge_ai';
}

if (!process.env.JWT_SECRET) {
  if (isProduction) {
    console.error('JWT_SECRET is required in production.');
    process.exit(1);
  }

  process.env.JWT_SECRET =
    'local-development-only-change-this-secret';
}

// CORS configuration
const allowedOrigins = (
  process.env.CLIENT_URL ||
  'http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: 'cross-origin'
    }
  })
);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(
        Object.assign(
          new Error('Origin not allowed by CORS'),
          { status: 403 }
        )
      );
    }
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// API rate limiting
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false
  })
);

// Health check
app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'degraded',
    service: 'TalentBridge API',
    database: connected ? 'connected' : 'disconnected'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

// Global error handler
app.use((err, req, res, next) => {
  if (Number.isInteger(err.retryAfter) && err.retryAfter > 0) {
    res.set('Retry-After', String(err.retryAfter));
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      message: 'Resume file is too large.'
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      message: 'Resume upload was invalid.'
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      message: 'This record already exists.'
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      message: 'Invalid identifier.'
    });
  }

  if (err.status === 403 &&
      err.message === 'Origin not allowed by CORS') {
    return res.status(403).json({
      message: 'Origin not allowed.'
    });
  }

  console.error(err);

  const status =
    err.status && err.status >= 400 && err.status < 600
      ? err.status
      : 500;

  res.status(status).json({
    message:
      status === 500
        ? 'An unexpected server error occurred.'
        : (err.message || 'Request failed.')
  });
});

// MongoDB connection and server startup
const port = process.env.PORT || 5000;

function configureMongoDnsResolvers() {
  const configuredServers = process.env.MONGODB_DNS_SERVERS?.trim();
  if (!configuredServers) return;

  const servers = configuredServers.split(',').map(server => server.trim()).filter(Boolean);
  if (!servers.length || servers.some(server => !isIP(server))) {
    throw new Error('MONGODB_DNS_SERVERS must be a comma-separated list of DNS server IP addresses.');
  }

  // The MongoDB driver's SRV/TXT queries use dns.promises.resolve; dns.lookup remains OS-managed.
  dns.setServers(servers);
  console.log('Configured DNS resolvers for MongoDB SRV/TXT lookups.');
}

async function startServer() {
  try {
    configureMongoDnsResolvers();
    console.log('Connecting to MongoDB...');

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000
    });

    console.log('MongoDB connected successfully.');

    const server = app.listen(port, () => {
      console.log(`TalentBridge API listening on port ${port}`);
    });

    const shutdown = async signal => {
      console.log(`${signal} received. Closing gracefully.`);

      server.close(async () => {
        await mongoose.connection.close();
        process.exit(0);
      });
    };

    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));

  } catch (err) {
    console.error('\nMongoDB connection failed.');
    console.error('Error name:', err.name);
    console.error('Error message:', err.message);

    if (err.reason) {
      console.error('Server selection details:', err.reason);
    }

    console.error('\nCheck your MongoDB Atlas credentials,');
    console.error('connection string, IP access list and cluster status.');

    process.exit(1);
  }
}

startServer();
