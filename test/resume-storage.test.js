const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { saveResume, readResume, deleteResume } = require('../src/db');

test('local resume storage saves, reads, and deletes files outside production', async () => {
  if (process.env.NODE_ENV === 'production') return;
  const storagePath = `resumes/test-${crypto.randomUUID()}.pdf`;
  const savedPath = await saveResume(storagePath, Buffer.from('%PDF-test'), 'application/pdf');

  assert.equal(savedPath, `local:${storagePath}`);
  assert.deepEqual(await readResume(savedPath), Buffer.from('%PDF-test'));

  await deleteResume(savedPath);
  assert.equal(await readResume(savedPath), null);
});
