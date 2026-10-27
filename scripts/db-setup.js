// npm run db:setup  -  creates the database and the app's MariaDB user using the admin login from .env.
// Replaces running db/setup.sql by hand in phpMyAdmin.
require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT) || 3306;
  const adminUser = process.env.DB_ADMIN_USER || 'root';
  const adminPass = process.env.DB_ADMIN_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'worknet';
  const appUser = process.env.DB_USER || 'worknet';
  const appPass = process.env.DB_PASSWORD || '';

  let conn;
  try {
    conn = await mysql.createConnection({ host, port, user: adminUser, password: adminPass });
  } catch (err) {
    console.error(`Could not connect to MariaDB at ${host}:${port} as "${adminUser}": ${err.message}`);
    console.error('Is MariaDB running (XAMPP: start "MySQL")? If root has a password, set DB_ADMIN_PASSWORD in .env.');
    process.exit(1);
  }

  try {
    await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [dbName]);
    console.log(`Database "${dbName}" is ready.`);

    if (appUser === adminUser) {
      console.log(`DB_USER is the admin user ("${adminUser}"), so no separate user was created.`);
    } else {
      if (!appPass) throw new Error('Set DB_PASSWORD in .env first (the password for the new "' + appUser + '" user).');
      for (const h of ['localhost', '127.0.0.1']) {
        await conn.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [appUser, h, appPass]);
        await conn.query('ALTER USER ?@? IDENTIFIED BY ?', [appUser, h, appPass]);
        await conn.query('GRANT ALL PRIVILEGES ON ??.* TO ?@?', [dbName, appUser, h]);
      }
      await conn.query('FLUSH PRIVILEGES');
      console.log(`User "${appUser}" is ready with access to "${dbName}".`);
    }
    console.log('Done. Tables are created automatically when you run: npm run dev');
  } catch (err) {
    console.error('Setup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
})();
