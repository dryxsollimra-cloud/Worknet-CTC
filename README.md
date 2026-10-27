# WorkNet (Node.js)

Local job board for Iriga City. Express + MariaDB back end serving the original WorkNet UI.

## Prerequisites
- **Node.js 20 LTS or newer** (22 LTS recommended) and npm 10+
- **MariaDB 10.5 or newer** (10.11 / 11.4 LTS recommended), running and reachable, with an admin login to create the database
- Internet access for the first `npm install`, and in the browser for Google Fonts
- No C++ build tools needed (the `mysql2` driver is pure JavaScript)

## Run it (no phpMyAdmin or SQL files needed)
```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env  -> set JWT_SECRET and DB_PASSWORD
npm run db:start            # optional, Windows/XAMPP: starts MariaDB (or start MySQL in the XAMPP Control Panel)
npm run setup               # creates the database + app user, and compiles Tailwind CSS
npm run dev                 # http://localhost:3000  (tables are created automatically; the site starts with no jobs)
```
`npm run db:setup` uses `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` from `.env` (XAMPP default: `root`, empty password).
During UI work run `npm run watch:css` in a second terminal.
`npm run db:clear-jobs` deletes every job, plus the applications, saved-job entries and uploaded resumes attached to them.

Production: set `NODE_ENV=production`, a 32+ char `JWT_SECRET`, `TRUST_PROXY=1` if behind a proxy, put it behind HTTPS, run `npm run build:css`, then `npm start`.

## Dependencies
Runtime: express, mysql2, bcryptjs, jsonwebtoken, cookie-parser, multer, helmet, express-rate-limit, dotenv
Dev: tailwindcss 3.4.17 (same version the CDN build used)

## Layout
```
server.js                 app entry, security headers, static files, error handling
src/config.js             env + paths
src/db.js                 MariaDB pool, table creation
db/setup.sql              one-time CREATE DATABASE / CREATE USER script
src/seed-data.json        old sample listings (no longer loaded)
src/routes/               auth, jobs, saved, applications
src/middleware/auth.js    JWT cookie handling, role guards
public/                   index.html, js/app.js (now calls the API), css/
tailwind.config.js        moved from js/tailwind-config.js
uploads/                  uploaded resumes (git-ignored, not web-accessible)
```

## API
| Method | Path | Who |
|---|---|---|
| GET | /api/meta | anyone (categories, job types) |
| POST | /api/auth/register, /login, /logout; GET /api/auth/me | anyone |
| GET | /api/jobs?q=&category=&type=&sort=new\|pay | anyone |
| GET | /api/jobs/:id | anyone |
| POST | /api/jobs | employer |
| GET / PUT / DELETE | /api/saved, /api/saved/:jobId | logged in |
| POST | /api/applications/job/:jobId (multipart: name, phone, email, note, cv) | job seeker |
| GET | /api/applications/job/:jobId | employer who owns the job |
| GET | /api/applications/:id/cv | employer who owns the job |

## What changed from the static version
- Jobs, accounts, saved jobs and applications now live in MariaDB instead of an in-page array / `localStorage`.
- Passwords: bcrypt (cost 12) instead of client-side SHA-256. Sessions: signed JWT in an httpOnly, SameSite=Strict cookie.
- Resume uploads are really stored (random filenames, 5 MB limit, extension + MIME + file-signature check) outside `public/`.
- Tailwind is compiled at build time instead of loaded from the CDN.
- Server re-validates everything the browser validates.

## Not included yet (suggested next steps)
- Employer dashboard UI (the API for viewing applicants and downloading CVs exists)
- Email notifications on new applications, password reset, email verification
- Pagination (list is capped at 200 jobs), job edit/delete
- Automated tests
