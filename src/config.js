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

module.exports = {
  root,
  isProd,
  port: Number(process.env.PORT) || 3000,
  jwtSecret,
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    serviceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || ''
  },
  trustProxy: process.env.TRUST_PROXY === '1',
  cookieName: 'wn_token',
  tokenTtlSeconds: 60 * 60 * 24 * 7,
  maxCvBytes: 5 * 1024 * 1024
};
