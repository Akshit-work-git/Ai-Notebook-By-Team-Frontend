import { getUserBySessionToken } from '../db.mjs';

export function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  const cookie = req.headers.cookie || '';
  const match = cookie.split(';').map((p) => p.trim()).find((p) => p.startsWith('session='));
  if (!match) return null;
  return decodeURIComponent(match.slice('session='.length));
}

export function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

export function optionalAuth(req, _res, next) {
  req.user = getUserBySessionToken(readToken(req));
  next();
}

export function requireAuth(req, res, next) {
  const user = getUserBySessionToken(readToken(req));
  if (!user) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }
  req.user = user;
  next();
}
