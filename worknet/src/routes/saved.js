const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const ids = db.prepare('SELECT job_id FROM saved_jobs WHERE user_id = ?').all(req.user.id).map((r) => r.job_id);
  res.json({ ids });
});

router.put('/:jobId(\\d+)', (req, res) => {
  const job = db.prepare('SELECT id FROM jobs WHERE id = ?').get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found.' });
  db.prepare('INSERT OR IGNORE INTO saved_jobs (user_id, job_id) VALUES (?, ?)').run(req.user.id, job.id);
  res.json({ ok: true });
});

router.delete('/:jobId(\\d+)', (req, res) => {
  db.prepare('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?').run(req.user.id, req.params.jobId);
  res.json({ ok: true });
});

module.exports = router;
