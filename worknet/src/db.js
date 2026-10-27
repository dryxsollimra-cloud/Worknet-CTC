const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');
const seed = require('./seed-data.json');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
fs.mkdirSync(config.uploadDir, { recursive: true });

const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL CHECK (role IN ('seeker','employer')),
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id          INTEGER REFERENCES users(id) ON DELETE SET NULL,
      company          TEXT NOT NULL,
      title            TEXT NOT NULL,
      category         TEXT NOT NULL,
      type             TEXT NOT NULL,
      location         TEXT NOT NULL,
      min_pay          INTEGER NOT NULL,
      max_pay          INTEGER NOT NULL,
      email            TEXT NOT NULL,
      phone            TEXT NOT NULL,
      description      TEXT NOT NULL,
      responsibilities TEXT NOT NULL DEFAULT '[]',
      requirements     TEXT NOT NULL DEFAULT '[]',
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id);

    CREATE TABLE IF NOT EXISTS saved_jobs (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, job_id)
    );

    CREATE TABLE IF NOT EXISTS applications (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id       INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name         TEXT NOT NULL,
      phone        TEXT NOT NULL,
      email        TEXT NOT NULL,
      note         TEXT NOT NULL DEFAULT '',
      cv_file      TEXT NOT NULL,
      cv_original  TEXT NOT NULL,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (job_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_apps_job ON applications(job_id);
  `);

  // Seed the sample listings once, on an empty database.
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM jobs').get();
  if (n === 0) {
    const insert = db.prepare(`
      INSERT INTO jobs (company,title,category,type,location,min_pay,max_pay,email,phone,description,responsibilities,requirements,created_at)
      VALUES (@company,@title,@category,@type,@location,@min,@max,@email,@phone,@desc,@resp,@req, datetime('now', @offset))
    `);
    db.transaction(() => {
      for (const j of seed) {
        insert.run({ ...j, resp: JSON.stringify(j.resp), req: JSON.stringify(j.req), offset: `-${j.daysAgo} days` });
      }
    })();
    console.log(`[db] Seeded ${seed.length} sample jobs.`);
  }
}

// Run on first require so any module can safely prepare statements at load time.
initDb();

module.exports = { db, initDb };
