const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const isProd = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  if (isProd) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
  }
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn('[config] JWT_SECRET not set - using a temporary one. Logins reset on every restart.');
}

const resolve = (p, fallback) => path.resolve(root, p || fallback);

module.exports = {
  root,
  isProd,
  port: Number(process.env.PORT) || 3000,
  jwtSecret,
  dbPath: resolve(process.env.DB_PATH, './data/worknet.db'),
  uploadDir: resolve(process.env.UPLOAD_DIR, './uploads'),
  trustProxy: process.env.TRUST_PROXY === '1',
  cookieName: 'wn_token',
  tokenTtlSeconds: 60 * 60 * 24 * 7,
  maxCvBytes: 5 * 1024 * 1024
};
