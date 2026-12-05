const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { db, saveResume, readResume, deleteResume, applicationDocumentId } = require('../db');
const wrap = require('../async');
const { str, isEmail, isPhone } = require('../validate');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const ALLOWED = {
  '.pdf': true,
  '.doc': true,
  '.docx': true
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxCvBytes, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[ext]) {
      return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'cv'));
    }
    cb(null, true);
  }
});

// Check the actual file bytes - the browser-supplied MIME type can be faked.
function hasValidSignature(buffer, ext) {
  if (ext === '.pdf') return buffer.subarray(0, 4).toString('latin1') === '%PDF';
  if (ext === '.docx') return buffer[0] === 0x50 && buffer[1] === 0x4b; // PK zip container
  if (ext === '.doc') return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  return false;
}

// POST /api/applications/job/:jobId   (multipart: name, phone, email, note, cv)
router.post('/job/:jobId', requireRole('seeker'), (req, res, next) => {
  upload.single('cv')(req, res, async (err) => {
    if (err) return next(err);
    const file = req.file;
    try {
      const jobRef = db.collection('jobs').doc(req.params.jobId);
      const job = await jobRef.get();
      if (!job.exists) return res.status(404).json({ error: 'Job not found.' });

      const name = str(req.body.name), phone = str(req.body.phone), email = str(req.body.email), note = str(req.body.note);
      if (!name || name.length > 100) return res.status(400).json({ error: 'Enter your full name.' });
      if (!isPhone(phone)) return res.status(400).json({ error: 'Enter a valid mobile number, like 0917 123 4567.' });
      if (!isEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
      if (note.length > 2000) return res.status(400).json({ error: 'Cover note must be 2,000 characters or fewer.' });
      if (!file) return res.status(400).json({ error: 'Attach your resume or CV (PDF or Word, up to 5 MB).' });
      const ext = path.extname(file.originalname).toLowerCase();
      if (!hasValidSignature(file.buffer, ext)) {
        return res.status(400).json({ error: 'That file does not look like a valid PDF or Word document.' });
      }

      const applicationRef = db.collection('applications').doc(applicationDocumentId(jobRef.id, req.user.id));
      let storagePath = `resumes/${applicationRef.id}/${crypto.randomUUID()}${ext}`;
      const originalName = file.originalname.split(/[\\/]/).pop().replace(/[\r\n]/g, '').slice(0, 200);
      try {
        const savedPath = await saveResume(storagePath, file.buffer, file.mimetype);
        storagePath = savedPath;
      } catch (storageError) {
        console.error('Could not upload resume to Firebase Storage:', storageError.message);
        return res.status(503).json({ error: 'Resume upload is temporarily unavailable. Please try again.' });
      }

      try {
        await db.runTransaction(async (transaction) => {
          const [currentJob, existingApplication] = await Promise.all([
            transaction.get(jobRef),
            transaction.get(applicationRef)
          ]);
          if (!currentJob.exists) {
            const missingJob = new Error('Job not found.');
            missingJob.code = 'job-not-found';
            throw missingJob;
          }
          if (existingApplication.exists) {
            const duplicate = new Error('Application already exists.');
            duplicate.code = 'application-already-exists';
            throw duplicate;
          }
          transaction.create(applicationRef, {
            job_id: jobRef.id,
            user_id: req.user.id,
            name,
            phone,
            email,
            note,
            cv_file: storagePath,
            cv_original: originalName,
            cv_mime: file.mimetype,
            status: 'pending',
            updated_at: new Date(),
            created_at: new Date()
          });
        });
      } catch (transactionError) {
        try {
          await deleteResume(storagePath);
        } catch (cleanupError) {
          console.error('Could not remove an unclaimed resume from Firebase Storage:', cleanupError.message);
        }
        if (transactionError.code === 'application-already-exists') {
          return res.status(409).json({ error: 'You already applied for this job.' });
        }
        if (transactionError.code === 'job-not-found') {
          return res.status(404).json({ error: 'Job not found.' });
        }
        throw transactionError;
      }
      res.status(201).json({ ok: true });
    } catch (error) {
      next(error);
    }
  });
});

// ---- Job seeker side: view all applications and their status ----
router.get('/mine', requireRole('seeker'), wrap(async (req, res) => {
  const snapshot = await db.collection('applications').where('user_id', '==', req.user.id).get();
  const applications = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  applications.sort((a, b) => {
    const aTime = a.created_at && typeof a.created_at.toMillis === 'function' ? a.created_at.toMillis() : 0;
    const bTime = b.created_at && typeof b.created_at.toMillis === 'function' ? b.created_at.toMillis() : 0;
    return bTime - aTime;
  });

  const items = await Promise.all(applications.map(async (application) => {
    const job = await db.collection('jobs').doc(application.job_id).get();
    const status = ['pending', 'approved', 'denied'].includes(application.status)
      ? application.status
      : 'pending';
    if (!job.exists) {
      return {
        id: application.id,
        job_id: application.job_id,
        status,
        created_at: application.created_at && typeof application.created_at.toDate === 'function'
          ? application.created_at.toDate()
          : null,
        job: null
      };
    }
    const data = job.data();
    return {
      id: application.id,
      job_id: job.id,
      status,
      created_at: application.created_at && typeof application.created_at.toDate === 'function'
        ? application.created_at.toDate()
        : null,
      job: {
        id: job.id,
        company: data.company,
        title: data.title,
        location: data.location,
        category: data.category,
        type: data.type,
        min: data.min_pay,
        max: data.max_pay
      }
    };
  }));

  res.json({ applications: items });
}));

// ---- Employer side: view applicants for jobs you posted ----
router.get('/job/:jobId', requireRole('employer'), wrap(async (req, res) => {
  const job = await db.collection('jobs').doc(req.params.jobId).get();
  if (!job.exists || job.data().user_id !== req.user.id) return res.status(404).json({ error: 'Job not found.' });
  const snapshot = await db.collection('applications').where('job_id', '==', req.params.jobId).get();
  const applications = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => b.created_at.toMillis() - a.created_at.toMillis());
  res.json({
    applications: applications.map(({ id, name, phone, email, note, cv_original, status, created_at }) => ({
      id, name, phone, email, note, cv_original,
      status: ['pending', 'approved', 'denied'].includes(status) ? status : 'pending',
      created_at: created_at.toDate()
    }))
  });
}));

router.patch('/:id/status', requireRole('employer'), wrap(async (req, res) => {
  const status = str(req.body && req.body.status);
  if (!['pending', 'approved', 'denied'].includes(status)) {
    return res.status(400).json({ error: 'Status must be pending, approved, or denied.' });
  }

  const applicationRef = db.collection('applications').doc(req.params.id);
  const application = await applicationRef.get();
  if (!application.exists) return res.status(404).json({ error: 'Application not found.' });

  const data = application.data();
  const job = await db.collection('jobs').doc(data.job_id).get();
  if (!job.exists || job.data().user_id !== req.user.id) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  await applicationRef.update({ status, updated_at: new Date() });
  res.json({ ok: true, status });
}));

router.delete('/:id', requireRole('seeker'), wrap(async (req, res) => {
  const applicationRef = db.collection('applications').doc(req.params.id);
  const application = await applicationRef.get();
  if (!application.exists) return res.status(404).json({ error: 'Application not found.' });

  const data = application.data();
  if (data.user_id !== req.user.id) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  await applicationRef.delete();
  if (data.cv_file) {
    await deleteResume(data.cv_file).catch((cleanupError) => {
      console.error('Could not remove deleted application resume:', cleanupError.message);
    });
  }
  res.json({ ok: true });
}));

router.get('/:id/cv', requireRole('employer'), wrap(async (req, res) => {
  const application = await db.collection('applications').doc(req.params.id).get();
  if (!application.exists) return res.status(404).json({ error: 'Application not found.' });
  const data = application.data();
  const job = await db.collection('jobs').doc(data.job_id).get();
  if (!job.exists || job.data().user_id !== req.user.id) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  let bytes;
  try {
    bytes = await readResume(data.cv_file);
  } catch (error) {
    console.error('Could not download resume:', error.message);
    return res.status(503).json({ error: 'Resume is temporarily unavailable. Please try again.' });
  }
  if (!bytes) return res.status(404).json({ error: 'File not found.' });
  res.type(data.cv_mime).attachment(data.cv_original).send(bytes);
}));

module.exports = router;
