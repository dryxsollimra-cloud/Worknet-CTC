const test = require('node:test');
const assert = require('node:assert/strict');
const { filterJobs } = require('../src/jobs-utils');

const doc = (id, data) => ({ id, data: () => data });
const job = (overrides = {}) => ({
  company: 'Acme',
  title: 'Field Engineer',
  category: 'Skilled Trades',
  type: 'Full-time',
  location: 'Iriga City',
  min_pay: 10000,
  max_pay: 20000,
  email: 'jobs@example.com',
  phone: '09171234567',
  description: 'Maintain network equipment',
  responsibilities: ['Maintain equipment'],
  requirements: ['Experience'],
  created_at: new Date('2026-12-01T00:00:00Z'),
  ...overrides
});

test('job search applies every term case-insensitively and respects category and type', () => {
  const docs = [
    doc('matching', job()),
    doc('wrong-term', job({ description: 'Maintain office equipment' })),
    doc('wrong-category', job({ category: 'Healthcare' }))
  ];

  const results = filterJobs(docs, {
    category: 'Skilled Trades',
    type: 'Full-time',
    q: 'FIELD network',
    sort: 'new'
  }, Date.parse('2026-12-05T00:00:00Z'));

  assert.deepEqual(results.map((result) => result.id), ['matching']);
});

test('jobs are sorted by requested field, capped at 200, and mapped to the API shape', () => {
  const docs = Array.from({ length: 205 }, (_, i) => doc(`job-${String(i).padStart(3, '0')}`, job({
    max_pay: i,
    created_at: new Date(Date.parse('2026-12-01T00:00:00Z') + i * 1000)
  })));

  const results = filterJobs(docs, { sort: 'pay' }, Date.parse('2026-12-05T00:00:00Z'));

  assert.equal(results.length, 200);
  assert.equal(results[0].id, 'job-204');
  assert.equal(results[0].max, 204);
  assert.equal(results[0].days, 3);
  assert.deepEqual(results[0].resp, ['Maintain equipment']);
  assert.deepEqual(results[0].req, ['Experience']);
  const newest = filterJobs(docs, { sort: 'new' });
  assert.equal(newest[0].id, 'job-204');
});
