const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pushr';
const internalSecret = process.env.PUSHR_INTERNAL_SECRET || 'pushr_internal_shared_secret_2026';

// 1. Security Headers (Helmet)
app.use(helmet({
  contentSecurityPolicy: false, // Permissive for local dashboard integration
  crossOriginEmbedderPolicy: false,
}));

// 2. Structured Request Logging & Correlation ID
app.use((req, res, next) => {
  const reqId = req.headers['x-request-id'] || crypto.randomUUID();
  req.id = reqId;
  res.setHeader('X-Request-Id', reqId);

  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logEntry = {
      timestamp: new Date().toISOString(),
      reqId,
      method: req.method,
      path: req.originalUrl || req.url,
      status: res.statusCode,
      durationMs: duration,
      userAgent: req.headers['user-agent'] || 'unknown',
    };
    // Exclude health checks from noisy logs if desired, or output standard JSON
    if (req.path !== '/health') {
      console.log(JSON.stringify(logEntry));
    }
  });

  next();
});

function isInternalSecretValid(req) {
  const headerSecret = req.headers['x-pushr-internal-secret'];
  if (!headerSecret || typeof headerSecret !== 'string') return false;
  const expected = process.env.PUSHR_INTERNAL_SECRET || 'pushr_internal_shared_secret_2026';
  const bufA = Buffer.from(headerSecret);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// 3. Rate Limiting Middleware
const authLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests to auth endpoints, please try again later' },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 2000, // Generous ceiling for API calls
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => isInternalSecretValid(req),
  message: { error: 'Too many requests, please slow down' },
});

app.use(cors());
app.use(express.json());
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);

// Routes
const authRouter = require('./routes/auth');
const releasesRouter = require('./routes/releases');
const internalRouter = require('./routes/internal');
const appsRouter = require('./routes/apps');

app.use('/api/auth', authRouter);
app.use('/api/releases', releasesRouter);
app.use('/api/internal', internalRouter);
app.use('/api/internal/releases', internalRouter);
app.use('/api/apps', appsRouter);

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'pushr-api',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

async function startServer() {
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`Connected to MongoDB at ${mongoUri}`);
  } catch (err) {
    console.warn(`Warning: MongoDB connection failed (${err.message}). API will run with limited persistence.`);
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Pushr Control Plane API listening on port ${port}`);
  });

  return { app, server };
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
