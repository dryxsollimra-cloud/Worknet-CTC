// npm run db:start  -  starts XAMPP's MariaDB in the background (Windows). Optional convenience.
// If it does not work on your machine, start "MySQL" in the XAMPP Control Panel instead.
require('dotenv').config();
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const xampp = process.env.XAMPP_DIR || 'C:\\xampp';
const exe = path.join(xampp, 'mysql', 'bin', 'mysqld.exe');
const ini = path.join(xampp, 'mysql', 'bin', 'my.ini');

if (!fs.existsSync(exe)) {
  console.error(`Could not find ${exe}. Set XAMPP_DIR in .env, or start MySQL from the XAMPP Control Panel.`);
  process.exit(1);
}
const child = spawn(exe, ['--defaults-file=' + ini, '--standalone'], { detached: true, stdio: 'ignore', windowsHide: true });
child.unref();
console.log('MariaDB is starting in the background. Give it a few seconds, then run: npm run dev');
