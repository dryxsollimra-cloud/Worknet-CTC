const crypto = require('crypto');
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

module.exports = {
  db,
  initDb,
  getStorageBucket,
  userDocumentId: (email) => documentId('user', email),
  savedJobDocumentId: (userId, jobId) => documentId('saved-job', userId, jobId),
  applicationDocumentId: (jobId, userId) => documentId('application', jobId, userId)
};
