// npm run db:clear-jobs  -  deletes ALL jobs, and with them every application and saved-job entry
// (foreign keys cascade). Uploaded resume files for those applications are removed too.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db');
const config = require('../src/config');

(async () => {
  if (!process.argv.includes('--yes')) {
    console.error('This deletes every job, application and saved job. Re-run with: node scripts/clear-jobs.js --yes');
    process.exit(1);
  }
  try {
    const [apps] = await pool.query('SELECT cv_file FROM applications');
    const [res] = await pool.query('DELETE FROM jobs');
    await pool.query('ALTER TABLE jobs AUTO_INCREMENT = 1');
    let removed = 0;
    for (const { cv_file } of apps) {
      try { fs.unlinkSync(path.join(config.uploadDir, path.basename(cv_file))); removed++; } catch (e) { /* already gone */ }
    }
    console.log(`Deleted ${res.affectedRows} job(s) and ${removed} resume file(s).`);
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
