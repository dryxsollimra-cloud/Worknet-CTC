require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const config = require('./src/config');
const { initDb } = require('./src/db');
const { attachUser } = require('./src/middleware/auth');
const { CATEGORIES, TYPES } = require('./src/constants');

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], // inline style="" attributes are used in the UI
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:'],
      'connect-src': ["'self'"],
      'upgrade-insecure-requests': config.isProd ? [] : null
    }
  }
}));

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(attachUser);

// ---- API ----
app.get('/api/meta', (_req, res) => res.json({ categories: CATEGORIES, types: TYPES }));
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/jobs', require('./src/routes/jobs'));
app.use('/api/saved', require('./src/routes/saved'));
app.use('/api/applications', require('./src/routes/applications'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// ---- Front end ----
app.use(express.static(path.join(config.root, 'public'), { maxAge: config.isProd ? '1h' : 0 }));
app.get('*', (_req, res) => res.sendFile(path.join(config.root, 'public', 'index.html')));

// ---- Errors ----
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Resume is larger than 5 MB. Upload a smaller file.'
      : 'Resume must be a PDF or Word file (.pdf, .doc, .docx).';
    return res.status(400).json({ error: msg });
  }
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

// Create tables / seed first, then accept traffic.
initDb().then(() => {
  app.listen(config.port, () => console.log(`WorkNet running at http://localhost:${config.port}`));
}).catch((err) => {
  console.error('Could not connect to MariaDB or prepare the schema:', err.message);
  console.error('Check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME in .env and that MariaDB is running (see db/setup.sql).');
  process.exit(1);
});
