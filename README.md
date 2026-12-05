# WorkNet (Node.js + Firebase)

Job board for Iriga City. Express serves the WorkNet UI and uses Cloud Firestore for app data and Firebase Storage for uploaded resumes.

## Prerequisites
- **Node.js 20 LTS or newer** (22 LTS recommended) and npm 10+
- A Firebase project with **Cloud Firestore** enabled in Native mode and a **Cloud Storage for Firebase** bucket
- A Firebase service account with permission to read/write Firestore and objects in the Storage bucket
- Internet access for the first `npm install`, and in the browser for Google Fonts

## Configure Firebase

1. Create a Firebase project and create a Firestore database in Native mode.
2. Enable Firebase Storage and note the bucket name shown in the Firebase console.
3. Create a service account for the app. Grant it only the access it needs for Firestore and the Storage bucket.
4. For local development, set `GOOGLE_APPLICATION_CREDENTIALS` to the service-account JSON file path. For Render, add these environment variables to the web service:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_STORAGE_BUCKET` (the exact bucket name from Firebase)
   - `FIREBASE_SERVICE_ACCOUNT_JSON` (the complete service-account JSON)
   - `JWT_SECRET` (at least 32 random characters)
   - `NODE_ENV=production`
   - `TRUST_PROXY=1`

Never commit a service-account key or put it in a public file. Firestore and Storage are accessed by the server Admin SDK; the app does not expose database credentials to browsers.

## Run locally

```bash
npm install
npm run build:css
npm run dev                  # http://localhost:3000
```

For local environment variables, copy `.env.example` to `.env`, then set the Firebase project and bucket values, `JWT_SECRET`, and `GOOGLE_APPLICATION_CREDENTIALS`. Do not paste credentials into `.env.example`.

On Render, use `npm install` as the build command and `npm start` as the start command. The install step automatically compiles the Tailwind stylesheet, including on production installs. Set the Firebase and production environment variables above in the Render dashboard. Uploaded CVs are stored in Firebase Storage when `FIREBASE_STORAGE_BUCKET` is configured. If Storage is not configured, the app temporarily stores CVs in the `uploads/` directory. That directory is local to the running server and may be lost after a restart or redeploy, so configure Firebase Storage for persistent uploads.

## Dependencies
Runtime: express, firebase-admin, bcryptjs, jsonwebtoken, cookie-parser, multer, helmet, express-rate-limit, dotenv, tailwindcss 3.4.17 (used to compile CSS during install)

## Layout
```
server.js                 app entry, security headers, static files, error handling
src/config.js             environment configuration
src/db.js                 Firebase Admin, Firestore and Storage access
src/jobs-utils.js         Firestore job filtering and API response mapping
src/seed-data.json        old sample listings (no longer loaded)
src/routes/               auth, jobs, saved, applications
src/middleware/auth.js    JWT cookie handling, role guards
public/                   index.html, js/app.js (now calls the API), css/
tailwind.config.js        moved from js/tailwind-config.js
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
- Jobs, accounts, saved jobs and applications live in Cloud Firestore instead of MariaDB or browser storage.
- Passwords: bcrypt (cost 12) instead of client-side SHA-256. Sessions: signed JWT in an httpOnly, SameSite=Strict cookie.
- Resume uploads are stored in Firebase Storage (random names, 5 MB limit, extension + MIME + file-signature check) and only downloaded by the owning employer through the authenticated API.
- Tailwind is compiled at build time instead of loaded from the CDN.
- Server re-validates everything the browser validates.

Existing MariaDB records are not copied automatically. The new Firestore collections start empty; export/import existing accounts, jobs, saved jobs, applications, and CV files separately if you need to retain them.

## Not included yet (suggested next steps)
- Employer dashboard UI (the API for viewing applicants and downloading CVs exists)
- Email notifications on new applications, password reset, email verification
- Pagination (list is capped at 200 jobs), job edit/delete
- Automated tests
