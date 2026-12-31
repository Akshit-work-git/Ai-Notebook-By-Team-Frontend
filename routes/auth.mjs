import { Router } from 'express';
import {
  createUser,
  getUserByEmail,
  verifyPassword,
  createSession,
  getUserBySessionToken,
  deleteSession,
} from '../db.mjs';
import { readToken, setSessionCookie, clearSessionCookie } from '../middleware/auth.mjs';

const router = Router();

function validEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

router.post('/signup', (req, res) => {
  try {
    const name = req.body?.name;
    const email = req.body?.email;
    const password = req.body?.password;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Enter a name (at least 2 characters).' });
    }
    if (!validEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (getUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const user = createUser(name, email, password);
    const session = createSession(user.id);
    setSessionCookie(res, session.token);
    res.status(201).json({ user, token: session.token });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Could not create account.' });
  }
});

router.post('/login', (req, res) => {
  try {
    const email = req.body?.email;
    const password = req.body?.password;
    if (!validEmail(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const row = getUserByEmail(email);
    if (!row || !verifyPassword(row, password)) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const session = createSession(row.id);
    setSessionCookie(res, session.token);
    res.json({
      user: { id: row.id, name: row.name, email: row.email },
      token: session.token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Could not log in.' });
  }
});

router.post('/logout', (req, res) => {
  deleteSession(readToken(req));
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = getUserBySessionToken(readToken(req));
  if (!user) return res.status(401).json({ error: 'Not logged in.' });
  res.json({ user });
});

export default router;
