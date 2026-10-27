const express = require('express');
const { db } = require('../db');
const { CATEGORIES, TYPES } = require('../constants');
const { str, isEmail, isPhone } = require('../validate');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const SELECT = `
  SELECT id, company, title, category, type, location, min_pay, max_pay, email, phone,
         description, responsibilities, requirements,
         CAST(julianday('now') - julianday(created_at) AS INTEGER) AS days
  FROM jobs`;

const parseList = (s) => { try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
const toJob = (r) => ({
  id: r.id, company: r.company, title: r.title, category: r.category, type: r.type, location: r.location,
  min: r.min_pay, max: r.max_pay, email: r.email, phone: r.phone, desc: r.description,
  resp: parseList(r.responsibilities), req: parseList(r.requirements), days: Math.max(0, r.days)
});
const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

// GET /api/jobs?q=&category=&type=&sort=new|pay
router.get('/', (req, res) => {
  const where = [];
  const params = [];

  const category = str(req.query.category);
  const type = str(req.query.type);
  if (category) { where.push('category = ?'); params.push(category); }
  if (type) { where.push('type = ?'); params.push(type); }

  const q = str(req.query.q).toLowerCase().slice(0, 100);
  for (const word of q.split(/\s+/).filter(Boolean).slice(0, 8)) {
    where.push(`lower(title || ' ' || company || ' ' || location || ' ' || category || ' ' || description) LIKE ? ESCAPE '\\'`);
    params.push(`%${likeEscape(word)}%`);
  }

  const order = req.query.sort === 'pay' ? 'max_pay DESC, id DESC' : 'created_at DESC, id DESC';
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 200`;
  res.json({ jobs: db.prepare(sql).all(...params).map(toJob) });
});

router.get('/:id(\\d+)', (req, res) => {
  const row = db.prepare(`${SELECT} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Job not found.' });
  res.json({ job: toJob(row) });
});

const insertJob = db.prepare(`
  INSERT INTO jobs (user_id, company, title, category, type, location, min_pay, max_pay, email, phone, description, responsibilities, requirements)
  VALUES (@user_id, @company, @title, @category, @type, @location, @min, @max, @email, @phone, @desc, @resp, @req)`);

router.post('/', requireRole('employer'), (req, res) => {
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

  const info = insertJob.run({
    user_id: req.user.id, company, title, category: b.category, type: b.type, location, min, max, email, phone, desc,
    resp: JSON.stringify(['See the job description above for duties.']),
    req: JSON.stringify(['Contact the employer for requirements.'])
  });
  const row = db.prepare(`${SELECT} WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ job: toJob(row) });
});

module.exports = router;
