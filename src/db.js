const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { applicationDefault, cert, getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const config = require('./config');

let serviceAccount = null;
if (config.firebase.serviceAccountJson) {
  try {
    serviceAccount = JSON.parse(config.firebase.serviceAccountJson);
  } catch (err) {
    throw new Error(`FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON: ${err.message}`);
  }
}

const app = getApps()[0] || initializeApp({
  credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
  projectId: config.firebase.projectId || (serviceAccount && serviceAccount.project_id),
  storageBucket: config.firebase.storageBucket || undefined
});
const db = getFirestore(app);

function documentId(...parts) {
  return crypto.createHash('sha256').update(parts.join('\0')).digest('hex');
}

async function initDb() {
  await db.collection('users').limit(1).get();
}

function getStorageBucket() {
  if (!config.firebase.storageBucket) {
    throw new Error('FIREBASE_STORAGE_BUCKET must be set to enable resume uploads.');
  }
  return getStorage(app).bucket(config.firebase.storageBucket);
}

const LOCAL_RESUME_PREFIX = 'local:';

function localResumePath(storagePath) {
  if (!storagePath.startsWith(LOCAL_RESUME_PREFIX)) return null;
  const relativePath = storagePath.slice(LOCAL_RESUME_PREFIX.length).replace(/[\\/]+/g, path.sep);
  const resolved = path.resolve(config.root, 'uploads', relativePath);
  if (!resolved.startsWith(path.resolve(config.root, 'uploads') + path.sep)) return null;
  return resolved;
}

async function saveResume(storagePath, buffer, contentType) {
  if (config.firebase.storageBucket) {
    await getStorageBucket().file(storagePath).save(buffer, {
      resumable: false,
      metadata: { contentType }
    });
    return storagePath;
  }
  if (config.isProd) {
    throw new Error('FIREBASE_STORAGE_BUCKET must be set to enable resume uploads.');
  }
  const localPath = path.resolve(config.root, 'uploads', storagePath);
  await fs.mkdir(path.dirname(localPath), { recursive: true });
  await fs.writeFile(localPath, buffer, { flag: 'wx' });
  return LOCAL_RESUME_PREFIX + storagePath;
}

async function readResume(storagePath) {
  const localPath = localResumePath(storagePath);
  if (localPath) {
    try {
      return await fs.readFile(localPath);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  const file = getStorageBucket().file(storagePath);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [bytes] = await file.download();
  return bytes;
}

async function deleteResume(storagePath) {
  if (!storagePath) return;
  const localPath = localResumePath(storagePath);
  if (localPath) {
    await fs.unlink(localPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    return;
  }
  await getStorageBucket().file(storagePath).delete({ ignoreNotFound: true });
}

module.exports = {
  db,
  initDb,
  getStorageBucket,
  saveResume,
  readResume,
  deleteResume,
  userDocumentId: (email) => documentId('user', email),
  savedJobDocumentId: (userId, jobId) => documentId('saved-job', userId, jobId),
  applicationDocumentId: (jobId, userId) => documentId('application', jobId, userId)
};
