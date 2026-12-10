# Student ERP

## Local setup

Copy `backend/.env.example` to `backend/.env`, then set the local MySQL credentials and a unique random `JWT_SECRET`. Keep `.env` local; Git ignores it. `DB_PORT` defaults to `3306`.

Install the frontend dependencies and build its deployable static directory:

```sh
npm ci --prefix frontend
npm run build --prefix frontend
```

The output is `frontend/dist`. Serve that directory locally to test the production asset layout. The build copies Chart.js into the published site and can inject `ERP_API_BASE_URL` from the build environment. Without that variable, local builds use the browser-host/port-5000 default in `frontend/api-config.js`.

## Permanent account deletion

Admin deletion permanently removes the user's login account and profile. Student deletion also removes that student's attendance, marks, fees, achievements, certificate files, and notices linked to the account. Faculty deletion removes that faculty member's assignments, attendance, marks, faculty-subject links, and linked notices. Uploaded PDFs are cleaned up after their database records are deleted. Shared subjects and timetable entries are retained.

The database deletions run in a transaction. If a database delete fails, the transaction is rolled back; uploaded files are removed after the database transaction commits.

Deleting a subject permanently removes its timetable entries, assignments, subject notices, faculty-subject links, student attendance, and marks in one transaction. Student records for other subjects are retained.

Students can edit or delete only their own achievement entries. Replacing or removing a certificate also cleans up the previous PDF.

## Faculty notices and assignment PDFs

Faculty can post notices for an assigned subject, edit only notices they authored, and attach optional PDFs to notices and assignments. Students see faculty notices for subjects matching their branch and semester, while existing college-wide notices remain visible. PDFs are limited to 10 MB.

Before deploying, back up the database, check that `subjects.subject_id` is compatible with the migration's `INT` column, and apply `backend/migrations/20261211_add_faculty_notice_assignment_pdfs.sql` in the intended environment. The migration is not run automatically.

For persistent uploads, mount a disk at `/var/data` and configure `UPLOADS_DIR=/var/data/uploads/achievements`. Achievement certificates remain in the `achievements` directory; notice and assignment PDFs are stored in the sibling `/var/data/uploads/documents` directory. Without persistent storage, local uploads may be lost on redeploy or instance replacement.

## Faculty live attendance

Faculty can mark every approved student matched to an assigned subject's branch and semester as present or absent for a date. There is one shared session per subject and date, so another faculty member assigned to that subject sees and can update the same record instead of creating duplicate attendance. Existing cumulative attendance totals are retained, and student/admin attendance summaries include both old totals and live sessions.

Before deploying this feature, back up the database and review/apply `backend/migrations/20261210_create_attendance_sessions.sql` in the intended environment. The migration is not run automatically; do not apply it to a live database without approval.

## Render, Railway, and Netlify deployment

1. Provision a MySQL database. Import the existing `student_erp` schema and only the data you are authorized to deploy. Create a dedicated application user rather than using `root`.
2. Deploy the backend on Render with root directory `backend`, build command `npm ci`, and start command `npm start`.
3. Configure the Render service variables: `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and a fresh `JWT_SECRET`. Set `FRONTEND_ORIGINS` to the exact Netlify site origin, such as `https://your-site.netlify.app` (no path or trailing slash). Render provides `PORT`.
4. Configure Netlify with the repository's `netlify.toml`. Set its build environment variable `ERP_API_BASE_URL` to the Render HTTPS service URL. The build fails on Netlify if this value is missing.
5. If achievement certificate uploads will be used, mount a Render persistent disk at `/var/data` and set `UPLOADS_DIR=/var/data/uploads/achievements`. Without persistent storage, local uploads may be lost on redeploy or instance replacement.
6. Smoke-test login, dashboards, account creation, and achievement uploads before using real student data.

Never commit or upload `.env` files. If a database credential was previously pushed to a shared repository, rotate it and update the host environment variables.

When an administrator creates a student or faculty account, the backend generates a random temporary password and returns it once with the username. The admin screen displays these credentials after creation; share them securely with the account holder.
