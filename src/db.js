const fs = require('fs');
const mysql = require('mysql2/promise');
const config = require('./config');

fs.mkdirSync(config.uploadDir, { recursive: true });

const pool = mysql.createPool({
  ...config.db,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(254) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    role          ENUM('seeker','employer') NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS jobs (
    id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id          INT UNSIGNED NULL,
    company          VARCHAR(120) NOT NULL,
    title            VARCHAR(120) NOT NULL,
    category         VARCHAR(60)  NOT NULL,
    type             VARCHAR(30)  NOT NULL,
    location         VARCHAR(120) NOT NULL,
    min_pay          INT UNSIGNED NOT NULL,
    max_pay          INT UNSIGNED NOT NULL,
    email            VARCHAR(254) NOT NULL,
    phone            VARCHAR(30)  NOT NULL,
    description      TEXT NOT NULL,
    responsibilities TEXT NOT NULL,
    requirements     TEXT NOT NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_jobs_created (created_at),
    KEY idx_jobs_user (user_id),
    CONSTRAINT fk_jobs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS saved_jobs (
    user_id    INT UNSIGNED NOT NULL,
    job_id     INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, job_id),
    CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_saved_job  FOREIGN KEY (job_id)  REFERENCES jobs(id)  ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS applications (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    job_id      INT UNSIGNED NOT NULL,
    user_id     INT UNSIGNED NOT NULL,
    name        VARCHAR(100) NOT NULL,
    phone       VARCHAR(30)  NOT NULL,
    email       VARCHAR(254) NOT NULL,
    note        TEXT NOT NULL,
    cv_file     VARCHAR(100) NOT NULL,
    cv_original VARCHAR(200) NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_app_job_user (job_id, user_id),
    CONSTRAINT fk_app_job  FOREIGN KEY (job_id)  REFERENCES jobs(id)  ON DELETE CASCADE,
    CONSTRAINT fk_app_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

// Creates the database itself if it does not exist yet (needs a user allowed to create databases, e.g. root).
async function ensureDatabase() {
  try { await pool.query('SELECT 1'); return; } catch (err) { if (err.code !== 'ER_BAD_DB_ERROR') throw err; }
  const { database, ...noDb } = config.db;
  const conn = await mysql.createConnection(noDb);
  try { await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]); }
  finally { await conn.end(); }
  console.log(`[db] Created database "${database}".`);
}

// Creates tables if missing. No sample jobs are inserted. Call (and await) before accepting requests.
async function initDb() {
  await ensureDatabase();
  for (const sql of TABLES) await pool.query(sql);
}

module.exports = { pool, initDb };
