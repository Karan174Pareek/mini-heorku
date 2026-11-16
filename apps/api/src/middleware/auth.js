const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'pushr_jwt_secret_key_2026';

function requireInternalSecret(req, res, next) {
  const expectedSecret = process.env.PUSHR_INTERNAL_SECRET || 'pushr_internal_shared_secret_2026';
  const provided = req.headers['x-pushr-internal-secret'];
  if (!provided) {
    return res.status(401).json({ error: 'Unauthorized: missing internal secret header' });
  }

  const bufExpected = Buffer.from(expectedSecret);
  const bufProvided = Buffer.from(provided);
  if (bufExpected.length !== bufProvided.length || !crypto.timingSafeEqual(bufExpected, bufProvided)) {
    return res.status(403).json({ error: 'Forbidden: invalid internal secret' });
  }

  next();
}

/**
 * Validates JWT Bearer token on public API endpoints.
 * Also allows internal calls that carry a valid X-Pushr-Internal-Secret header.
 */
function requireAuth(req, res, next) {
  // Allow internal secret bypass for internal pipelines / legacy test harnesses
  const internalSecret = req.headers['x-pushr-internal-secret'];
  const expectedSecret = process.env.PUSHR_INTERNAL_SECRET || 'pushr_internal_shared_secret_2026';
  if (internalSecret) {
    const bufExpected = Buffer.from(expectedSecret);
    const bufProvided = Buffer.from(internalSecret);
    if (bufExpected.length === bufProvided.length && crypto.timingSafeEqual(bufExpected, bufProvided)) {
      req.isInternal = true;
      return next();
    }
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid Authorization header' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
}

/**
 * Optional authentication: attaches req.user if a valid token is provided.
 */
function optionalAuth(req, res, next) {
  const internalSecret = req.headers['x-pushr-internal-secret'];
  const expectedSecret = process.env.PUSHR_INTERNAL_SECRET || 'pushr_internal_shared_secret_2026';
  if (internalSecret) {
    const bufExpected = Buffer.from(expectedSecret);
    const bufProvided = Buffer.from(internalSecret);
    if (bufExpected.length === bufProvided.length && crypto.timingSafeEqual(bufExpected, bufProvided)) {
      req.isInternal = true;
      return next();
    }
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (_) {
      // ignore invalid optional token
    }
  }
  next();
}

module.exports = {
  requireInternalSecret,
  requireAuth,
  optionalAuth,
  JWT_SECRET,
};


