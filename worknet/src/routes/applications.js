const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { db } = require('../db');
const { str, isEmail, isPhone } = require('../validate');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const ALLOWED = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    // Random server-side name; the user's filename is never used on disk.
    filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: config.maxCvBytes, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[ext] || !ALLOWED[ext].includes(file.mimetype)) {
      return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'cv'));
    }
    cb(null, true);
  }
});

// Check the actual file bytes - the browser-supplied MIME type can be faked.
function hasValidSignature(filePath, ext) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(8);
  try { fs.readSync(fd, buf, 0, 8, 0); } finally { fs.closeSync(fd); }
  if (ext === '.pdf') return buf.subarray(0, 4).toString('latin1') === '%PDF';
  if (ext === '.docx') return buf[0] === 0x50 && buf[1] === 0x4b; // PK zip container
  if (ext === '.doc') return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  return false;
}
const removeFile = (p) => { if (p) fs.unlink(p, () => {}); };

const insertApp = db.prepare(`
  INSERT INTO applications (job_id, user_id, name, phone, email, note, cv_file, cv_original)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

// POST /api/applications/job/:jobId   (multipart: name, phone, email, note, cv)
router.post('/job/:jobId(\\d+)', requireRole('seeker'), (req, res, next) => {
  upload.single('cv')(req, res, (err) => {
    if (err) return next(err);
    const file = req.file;
    const fail = (status, error) => { removeFile(file && file.path); return res.status(status).json({ error }); };

    const job = db.prepare('SELECT id FROM jobs WHERE id = ?').get(req.params.jobId);
    if (!job) return fail(404, 'Job not found.');

    const name = str(req.body.name), phone = str(req.body.phone), email = str(req.body.email), note = str(req.body.note);
    if (!name || name.length > 100) return fail(400, 'Enter your full name.');
    if (!isPhone(phone)) return fail(400, 'Enter a valid mobile number, like 0917 123 4567.');
    if (!isEmail(email)) return fail(400, 'Enter a valid email address.');
    if (note.length > 2000) return fail(400, 'Cover note must be 2,000 characters or fewer.');
    if (!file) return fail(400, 'Attach your resume or CV (PDF or Word, up to 5 MB).');
    if (!hasValidSignature(file.path, path.extname(file.filename))) return fail(400, 'That file does not look like a valid PDF or Word document.');

    try {
      insertApp.run(job.id, req.user.id, name, phone, email, note, file.filename, file.originalname.slice(0, 200));
    } catch (e) {
      if (e && e.code === 'SQLITE_CONSTRAINT_UNIQUE') return fail(409, 'You already applied for this job.');
      removeFile(file.path);
      return next(e);
    }
    res.status(201).json({ ok: true });
  });
});

// ---- Employer side: view applicants for jobs you posted ----
const ownsJob = db.prepare('SELECT id FROM jobs WHERE id = ? AND user_id = ?');

router.get('/job/:jobId(\\d+)', requireRole('employer'), (req, res) => {
  if (!ownsJob.get(req.params.jobId, req.user.id)) return res.status(404).json({ error: 'Job not found.' });
  const rows = db.prepare(`
    SELECT id, name, phone, email, note, cv_original, created_at
    FROM applications WHERE job_id = ? ORDER BY created_at DESC`).all(req.params.jobId);
  res.json({ applications: rows });
});

router.get('/:id(\\d+)/cv', requireRole('employer'), (req, res) => {
  const a = db.prepare(`
    SELECT a.cv_file, a.cv_original FROM applications a
    JOIN jobs j ON j.id = a.job_id
    WHERE a.id = ? AND j.user_id = ?`).get(req.params.id, req.user.id);
  if (!a) return res.status(404).json({ error: 'Application not found.' });

  const full = path.resolve(config.uploadDir, a.cv_file);
  if (!full.startsWith(config.uploadDir + path.sep) || !fs.existsSync(full)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.download(full, a.cv_original);
});

module.exports = router;
