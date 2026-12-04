// npm run db:clear-jobs  -  deletes all jobs, applications, saved jobs, and their stored resumes.
require('dotenv').config();
const { db, getStorageBucket } = require('../src/db');

async function deleteCollection(name, beforeDelete) {
  const collection = db.collection(name);
  let deleted = 0;
  while (true) {
    const snapshot = await collection.limit(400).get();
    if (snapshot.empty) return deleted;
    if (beforeDelete) {
      for (const doc of snapshot.docs) await beforeDelete(doc);
    }
    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snapshot.size;
  }
}

async function main() {
  if (!process.argv.includes('--yes')) {
    console.error('This deletes every job, application and saved job. Re-run with: node scripts/clear-jobs.js --yes');
    process.exitCode = 1;
    return;
  }

  try {
    const applications = await deleteCollection('applications', async (doc) => {
      const { cv_file: cvFile } = doc.data();
      if (cvFile) await getStorageBucket().file(cvFile).delete({ ignoreNotFound: true });
    });
    const savedJobs = await deleteCollection('saved_jobs');
    const jobs = await deleteCollection('jobs');
    console.log(`Deleted ${jobs} job(s), ${savedJobs} saved job(s), and ${applications} application(s) with their resumes.`);
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  }
}

main();
