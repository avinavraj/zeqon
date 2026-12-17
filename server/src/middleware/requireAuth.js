import { verifyToken } from '../lib/auth.js';
import { isDbConfigured } from '../lib/db.js';

export function requireAuth(req, res, next) {
  if (!isDbConfigured()) {
    return res.status(503).json({
      error: 'Neon DATABASE_URL is not configured on the server yet.',
    });
  }

  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const decoded = verifyToken(token);

  if (!decoded || !decoded.sub) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  req.user = {
    id: decoded.sub,
    email: decoded.email,
    displayName: decoded.displayName,
    handle: decoded.handle,
  };
  next();
}
