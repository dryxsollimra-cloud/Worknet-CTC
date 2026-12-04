const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { db, userDocumentId } = require('../db');
const wrap = require('../async');
const { ROLES } = require('../constants');
const { str, isEmail } = require('../validate');
const { issueCookie, clearCookie } = require('../middleware/auth');

const router = express.Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' }
});

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const DUP = { error: 'An account with this email already exists. Use the Log in tab.' };

// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

router.get('/me', (req, res) => res.json({ user: req.user ? publicUser(req.user) : null }));

router.post('/register', limiter, wrap(async (req, res) => {
  const name = str(req.body.fullname);
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const role = req.body.role;

  if (!name || name.length > 100) return res.status(400).json({ error: 'Enter your full name or business name.' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (Buffer.byteLength(password) > 72) return res.status(400).json({ error: 'Password is too long (72 bytes maximum).' });
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Choose job seeker or employer.' });

  const hash = await bcrypt.hash(password, 12);
  const userRef = db.collection('users').doc(userDocumentId(email));
  try {
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(userRef);
      if (existing.exists) {
        const err = new Error('Account already exists.');
        err.code = 'email-already-exists';
        throw err;
      }
      transaction.create(userRef, { name, email, password_hash: hash, role, created_at: new Date() });
    });
  } catch (err) {
    if (err.code === 'email-already-exists') return res.status(409).json(DUP);
    throw err;
  }
  issueCookie(res, userRef.id);
  res.status(201).json({ user: { id: userRef.id, name, email, role } });
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });

  const snapshot = await db.collection('users').doc(userDocumentId(email)).get();
  const user = snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null;
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Email or password is incorrect.' });

  issueCookie(res, user.id);
  res.json({ user: publicUser(user) });
}));

router.post('/logout', (_req, res) => {
  clearCookie(res);
  res.json({ ok: true });
});

module.exports = router;
