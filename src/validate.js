const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\s()-]{7,}$/;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isEmail = (v) => v.length <= 254 && EMAIL_RE.test(v);
const isPhone = (v) => v.length <= 30 && PHONE_RE.test(v);

module.exports = { str, isEmail, isPhone };
