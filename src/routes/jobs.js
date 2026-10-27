const express = require('express');
const { pool } = require('../db');
const wrap = require('../async');
const { CATEGORIES, TYPES } = require('../constants');
const { str, isEmail, isPhone } = require('../validate');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const SELECT = `
  SELECT id, company, title, category, type, location, min_pay, max_pay, email, phone,
         description, responsibilities, requirements,
         TIMESTAMPDIFF(DAY, created_at, NOW()) AS days
  FROM jobs`;

const parseList = (s) => { try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
const toJob = (r) => ({
  id: r.id, company: r.company, title: r.title, category: r.category, type: r.type, location: r.location,
  min: r.min_pay, max: r.max_pay, email: r.email, phone: r.phone, desc: r.description,
  resp: parseList(r.responsibilities), req: parseList(r.requirements), days: Math.max(0, Number(r.days))
});
// '|' is used as the LIKE escape character (see ESCAPE '|' below)
const likeEscape = (s) => s.replace(/[|%_]/g, (c) => '|' + c);

// GET /api/jobs?q=&category=&type=&sort=new|pay
router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];

  const category = str(req.query.category);
  const type = str(req.query.type);
  if (category) { where.push('category = ?'); params.push(category); }
  if (type) { where.push('type = ?'); params.push(type); }

  // utf8mb4_unicode_ci is case-insensitive, so LIKE needs no lower()
  const q = str(req.query.q).slice(0, 100);
  for (const word of q.split(/\s+/).filter(Boolean).slice(0, 8)) {
    where.push(`CONCAT_WS(' ', title, company, location, category, description) LIKE ? ESCAPE '|'`);
    params.push(`%${likeEscape(word)}%`);
  }

  const order = req.query.sort === 'pay' ? 'max_pay DESC, id DESC' : 'created_at DESC, id DESC';
  const [rows] = await pool.query(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 200`, params);
  res.json({ jobs: rows.map(toJob) });
}));

router.get('/:id(\\d+)', wrap(async (req, res) => {
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Job not found.' });
  res.json({ job: toJob(rows[0]) });
}));

router.post('/', requireRole('employer'), wrap(async (req, res) => {
  const b = req.body || {};
  const company = str(b.company), title = str(b.title), location = str(b.location), desc = str(b.desc);
  const email = str(b.email), phone = str(b.phone);
  const min = Number(b.min), max = Number(b.max);

  let error = '';
  if (!company || !title || !location || !desc) error = 'Fill in the company, job title, location, and description.';
  else if (company.length > 120 || title.length > 120 || location.length > 120) error = 'Company, title and location must each be 120 characters or fewer.';
  else if (desc.length > 5000) error = 'Description must be 5,000 characters or fewer.';
  else if (!CATEGORIES.includes(b.category)) error = 'Choose a valid category.';
  else if (!TYPES.includes(b.type)) error = 'Choose a valid job type.';
  else if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min || max > 10000000) error = 'Enter a pay range where the maximum is not lower than the minimum.';
  else if (!isEmail(email)) error = 'Enter a valid contact email.';
  else if (!isPhone(phone)) error = 'Enter a valid contact mobile number.';
  if (error) return res.status(400).json({ error });

  const [r] = await pool.query(
    `INSERT INTO jobs (user_id, company, title, category, type, location, min_pay, max_pay, email, phone, description, responsibilities, requirements)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [req.user.id, company, title, b.category, b.type, location, min, max, email, phone, desc,
     JSON.stringify(['See the job description above for duties.']), JSON.stringify(['Contact the employer for requirements.'])]
  );
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [r.insertId]);
  res.status(201).json({ job: toJob(rows[0]) });
}));

module.exports = router;
