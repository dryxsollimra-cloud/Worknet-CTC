const express = require('express');
const { db } = require('../db');
const wrap = require('../async');
const { CATEGORIES, TYPES } = require('../constants');
const { str, isEmail, isPhone } = require('../validate');
const { requireRole } = require('../middleware/auth');
const { filterJobs, toJob } = require('../jobs-utils');

const router = express.Router();

// GET /api/jobs?q=&category=&type=&sort=new|pay
router.get('/', wrap(async (req, res) => {
  const snapshot = await db.collection('jobs').get();
  const jobs = filterJobs(snapshot.docs, {
    category: str(req.query.category),
    type: str(req.query.type),
    q: str(req.query.q),
    sort: req.query.sort
  });
  res.json({ jobs });
}));

router.get('/:id', wrap(async (req, res) => {
  const snapshot = await db.collection('jobs').doc(req.params.id).get();
  if (!snapshot.exists) return res.status(404).json({ error: 'Job not found.' });
  res.json({ job: toJob(snapshot.id, snapshot.data()) });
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

  const jobRef = db.collection('jobs').doc();
  const job = {
    user_id: req.user.id,
    company,
    title,
    category: b.category,
    type: b.type,
    location,
    min_pay: min,
    max_pay: max,
    email,
    phone,
    description: desc,
    responsibilities: ['See the job description above for duties.'],
    requirements: ['Contact the employer for requirements.'],
    created_at: new Date()
  };
  await jobRef.create(job);
  res.status(201).json({ job: toJob(jobRef.id, job) });
}));

module.exports = router;
