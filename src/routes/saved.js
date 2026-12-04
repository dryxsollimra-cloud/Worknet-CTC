const express = require('express');
const { db, savedJobDocumentId } = require('../db');
const wrap = require('../async');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const snapshot = await db.collection('saved_jobs').where('user_id', '==', req.user.id).get();
  res.json({ ids: snapshot.docs.map((doc) => doc.data().job_id) });
}));

router.put('/:jobId', wrap(async (req, res) => {
  const jobRef = db.collection('jobs').doc(req.params.jobId);
  const savedRef = db.collection('saved_jobs').doc(savedJobDocumentId(req.user.id, req.params.jobId));
  try {
    await db.runTransaction(async (transaction) => {
      const [job, saved] = await Promise.all([transaction.get(jobRef), transaction.get(savedRef)]);
      if (!job.exists) {
        const missingJob = new Error('Job not found.');
        missingJob.code = 'job-not-found';
        throw missingJob;
      }
      if (!saved.exists) {
        transaction.create(savedRef, { user_id: req.user.id, job_id: jobRef.id, created_at: new Date() });
      }
    });
  } catch (err) {
    if (err.code === 'job-not-found') return res.status(404).json({ error: 'Job not found.' });
    throw err;
  }
  res.json({ ok: true });
}));

router.delete('/:jobId', wrap(async (req, res) => {
  await db.collection('saved_jobs').doc(savedJobDocumentId(req.user.id, req.params.jobId)).delete();
  res.json({ ok: true });
}));

module.exports = router;
