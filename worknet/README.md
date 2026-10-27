# WorkNet (Node.js)

Local job board for Iriga City. Express + SQLite back end serving the original WorkNet UI.

## Prerequisites
- **Node.js 20 LTS or newer** (22 LTS recommended) and npm 10+
- **Build tools only if `better-sqlite3` has no prebuilt binary for your platform** (rare):
  - Windows: Visual Studio Build Tools ("Desktop development with C++") + Python 3
  - macOS: `xcode-select --install`
  - Linux: `build-essential python3`
- Internet access for the first `npm install`, and in the browser for Google Fonts

## Run it
```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run build:css           # compiles Tailwind -> public/css/tailwind.css (required once, and after UI class changes)
npm run dev                 # http://localhost:3000   (auto-restarts on server changes)
```
During UI work run `npm run watch:css` in a second terminal.

Production: set `NODE_ENV=production`, a 32+ char `JWT_SECRET`, `TRUST_PROXY=1` if behind a proxy, put it behind HTTPS, run `npm run build:css`, then `npm start`.

## Dependencies
Runtime: express, better-sqlite3, bcryptjs, jsonwebtoken, cookie-parser, multer, helmet, express-rate-limit, dotenv
Dev: tailwindcss 3.4.17 (same version the CDN build used)

## Layout
```
server.js                 app entry, security headers, static files, error handling
src/config.js             env + paths
src/db.js                 SQLite schema + one-time seed of the 12 sample jobs
src/seed-data.json        sample listings (from the original app.js)
src/routes/               auth, jobs, saved, applications
src/middleware/auth.js    JWT cookie handling, role guards
public/                   index.html, js/app.js (now calls the API), css/
tailwind.config.js        moved from js/tailwind-config.js
data/   uploads/          SQLite file and uploaded resumes (git-ignored, not web-accessible)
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
- Jobs, accounts, saved jobs and applications now live in SQLite instead of an in-page array / `localStorage`.
- Passwords: bcrypt (cost 12) instead of client-side SHA-256. Sessions: signed JWT in an httpOnly, SameSite=Strict cookie.
- Resume uploads are really stored (random filenames, 5 MB limit, extension + MIME + file-signature check) outside `public/`.
- Tailwind is compiled at build time instead of loaded from the CDN.
- Server re-validates everything the browser validates.

## Not included yet (suggested next steps)
- Employer dashboard UI (the API for viewing applicants and downloading CVs exists)
- Email notifications on new applications, password reset, email verification
- Pagination (list is capped at 200 jobs), job edit/delete
- Automated tests
