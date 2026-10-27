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
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'worknet',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'worknet'
  },
  uploadDir: resolve(process.env.UPLOAD_DIR, './uploads'),
  trustProxy: process.env.TRUST_PROXY === '1',
  cookieName: 'wn_token',
  tokenTtlSeconds: 60 * 60 * 24 * 7,
  maxCvBytes: 5 * 1024 * 1024
};
