const express = require('express');
const { pool } = require('../db');
const wrap = require('../async');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT job_id FROM saved_jobs WHERE user_id = ?', [req.user.id]);
  res.json({ ids: rows.map((r) => r.job_id) });
}));

router.put('/:jobId(\\d+)', wrap(async (req, res) => {
  const [jobs] = await pool.query('SELECT id FROM jobs WHERE id = ?', [req.params.jobId]);
  if (!jobs[0]) return res.status(404).json({ error: 'Job not found.' });
  await pool.query('INSERT IGNORE INTO saved_jobs (user_id, job_id) VALUES (?, ?)', [req.user.id, jobs[0].id]);
  res.json({ ok: true });
}));

router.delete('/:jobId(\\d+)', wrap(async (req, res) => {
  await pool.query('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?', [req.user.id, req.params.jobId]);
  res.json({ ok: true });
}));

module.exports = router;
