const jwt = require('jsonwebtoken');
const config = require('../config');
const { db } = require('../db');

function issueCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: config.tokenTtlSeconds });
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: config.tokenTtlSeconds * 1000,
    path: '/'
  });
}

function clearCookie(res) {
  res.clearCookie(config.cookieName, { httpOnly: true, sameSite: 'strict', secure: config.isProd, path: '/' });
}

// Populates req.user when a valid cookie is present; never rejects.
async function attachUser(req, _res, next) {
  req.user = null;
  const token = req.cookies && req.cookies[config.cookieName];
  if (token) {
    try {
      const { sub } = jwt.verify(token, config.jwtSecret);
      const user = await db.collection('users').doc(sub).get();
      req.user = user.exists ? { id: user.id, ...user.data() } : null;
    } catch (err) {
      // Bad/expired token = logged out. A Firestore failure should surface as an error instead.
      if (!['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(err.name)) return next(err);
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  next();
}

const requireRole = (role) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  if (req.user.role !== role) {
    return res.status(403).json({ error: role === 'employer' ? 'Only employer accounts can do this.' : 'Only job seeker accounts can do this.' });
  }
  next();
};

module.exports = { issueCookie, clearCookie, attachUser, requireAuth, requireRole };
