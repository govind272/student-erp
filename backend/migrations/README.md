# Database migrations

The achievements feature adds the `student_achievements` table without altering
existing tables. Apply `20261209_create_student_achievements.sql` to the
`student_erp` database on other installations before using the feature. This
migration has already been applied to the configured database.

Students can view their own submissions. Admins and faculty can view all
submissions. Optional certificate PDFs are stored under
`backend/uploads/achievements` and are served only through the authenticated
certificate endpoint; files are limited to 10 MB.
