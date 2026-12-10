const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { canonicalBranchSql } = require("../utils/academic");

router.use(auth, requireRole("admin"));

// ===============================
// GET DASHBOARD STATISTICS
// ===============================

router.get("/stats", (req, res) => {

    const sql = `
        SELECT

        (SELECT COUNT(*) FROM students) AS totalStudents,

        (SELECT COUNT(*) FROM faculty) AS totalFaculty,

        (SELECT COUNT(*) FROM subjects) AS totalSubjects,

        (
            SELECT COUNT(*)
            FROM users
            WHERE status = 'pending'
            AND role = 'student'
        ) AS pendingStudents
    `;


    db.query(sql, (err, result) => {

        if (err) {

            console.log(err);

            return res.status(500).json({
                message: "Failed to load dashboard statistics"
            });

        }


        res.json(result[0]);

    });

});

router.get("/analytics", async (req, res) => {
    try {
        const [branchRows, yearRows, attendanceRows, performanceRows, registrationRows,
            facultyRegistrationRows, enrollmentTrendRows] =
            await Promise.all([
                db.promise().query(`
                    SELECT COALESCE(NULLIF(${canonicalBranchSql("branch")}, ''), 'Unassigned') AS branch,
                           COUNT(*) AS students
                    FROM students
                    GROUP BY COALESCE(NULLIF(${canonicalBranchSql("branch")}, ''), 'Unassigned')
                    ORDER BY branch
                `).then(([rows]) => rows),
                db.promise().query(`
                    SELECT COALESCE(NULLIF(TRIM(\`year\`), ''), 'Unspecified') AS year,
                           COUNT(*) AS students
                    FROM students
                    GROUP BY COALESCE(NULLIF(TRIM(\`year\`), ''), 'Unspecified')
                    ORDER BY year
                `).then(([rows]) => rows),
                db.promise().query(`
                    SELECT
                        (SELECT COALESCE(SUM(total_classes), 0)
                         FROM attendance) +
                        (SELECT COUNT(*) FROM attendance_session_records)
                            AS totalClasses,
                        (SELECT COALESCE(SUM(attended_classes), 0)
                         FROM attendance) +
                        (SELECT COUNT(*)
                         FROM attendance_session_records
                         WHERE status = 'present')
                            AS attendedClasses
                `).then(([rows]) => rows[0]),
                db.promise().query(`
                    SELECT s.subject_id AS subjectId,
                           s.subject_code AS subjectCode,
                           s.subject_name AS subjectName,
                           COUNT(m.mark_id) AS studentsWithMarks,
                           ROUND(AVG(m.internal_marks), 2) AS averageInternalMarks,
                           ROUND(AVG(m.external_marks), 2) AS averageExternalMarks
                    FROM subjects s
                    LEFT JOIN marks m ON m.subject_id = s.subject_id
                    GROUP BY s.subject_id, s.subject_code, s.subject_name
                    ORDER BY s.subject_code
                `).then(([rows]) => rows),
                db.promise().query(`
                    SELECT s.name,
                           s.enrollment_no AS enrollmentNo,
                           ${canonicalBranchSql("s.branch")} AS branch,
                           s.\`year\` AS year,
                           s.semester,
                           u.created_at AS registrationDate,
                           u.status
                    FROM students s
                    JOIN users u ON u.user_id = s.user_id
                    WHERE u.role = 'student'
                    ORDER BY u.created_at DESC, u.user_id DESC
                    LIMIT 8
                `).then(([rows]) => rows),
                db.promise().query(`
                    SELECT f.faculty_name AS facultyName,
                           u.created_at AS registrationDate
                    FROM faculty f
                    JOIN users u ON u.user_id = f.user_id
                    WHERE u.role = 'faculty'
                    ORDER BY u.created_at DESC, u.user_id DESC
                    LIMIT 5
                `).then(([rows]) => rows),
                db.promise().query(`
                    SELECT DATE_FORMAT(u.created_at, '%Y-%m') AS month,
                           COUNT(*) AS registrations
                    FROM users u
                    WHERE u.role = 'student'
                      AND u.created_at >= DATE_FORMAT(
                          DATE_SUB(CURRENT_DATE, INTERVAL 5 MONTH), '%Y-%m-01'
                      )
                      AND u.created_at < DATE_FORMAT(
                          DATE_ADD(CURRENT_DATE, INTERVAL 1 MONTH), '%Y-%m-01'
                      )
                    GROUP BY DATE_FORMAT(u.created_at, '%Y-%m')
                    ORDER BY month
                `).then(([rows]) => rows)
            ]);

        const totalClasses = Number(attendanceRows.totalClasses);
        const attendedClasses = Number(attendanceRows.attendedClasses);
        const nullableNumber = (value) => value === null ? null : Number(value);
        const departmentCounts = new Map([
            ["IT", 0],
            ["EE", 0],
            ["CE", 0]
        ]);
        branchRows.forEach((row) => {
            const rawBranch = String(row.branch || "").trim();
            const department = rawBranch.toUpperCase() === "CSE"
                ? "IT"
                : rawBranch.toUpperCase() || "Unassigned";
            departmentCounts.set(
                department,
                (departmentCounts.get(department) || 0) + Number(row.students)
            );
        });

        res.json({
            enrollmentByBranch: branchRows.map((row) => ({
                branch: row.branch,
                students: Number(row.students)
            })),
            departmentDistribution: Array.from(departmentCounts, ([department, students]) => ({
                department,
                students
            })),
            enrollmentByYear: yearRows.map((row) => ({
                year: row.year,
                students: Number(row.students)
            })),
            attendanceOverview: {
                totalClasses,
                attendedClasses,
                attendanceRate: totalClasses > 0
                    ? Number(((attendedClasses / totalClasses) * 100).toFixed(2))
                    : null
            },
            academicPerformanceBySubject: performanceRows.map((row) => ({
                ...row,
                studentsWithMarks: Number(row.studentsWithMarks),
                averageInternalMarks: nullableNumber(row.averageInternalMarks),
                averageExternalMarks: nullableNumber(row.averageExternalMarks)
            })),
            recentRegistrations: registrationRows,
            recentFacultyAccounts: facultyRegistrationRows,
            monthlyEnrollmentTrend: enrollmentTrendRows.map((row) => ({
                month: row.month,
                registrations: Number(row.registrations)
            }))
        });
    } catch (error) {
        console.error("Admin dashboard analytics error:", error);
        res.status(500).json({ message: "Failed to load dashboard analytics" });
    }
});

router.get("/search", async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (query.length < 2 || query.length > 80) {
        return res.status(400).json({
            message: "Search query must be between 2 and 80 characters"
        });
    }

    const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;

    try {
        const [studentRows, facultyRows, subjectRows] = await Promise.all([
            db.promise().query(`
                SELECT name AS title,
                       enrollment_no AS reference,
                       branch AS department
                FROM students
                WHERE name LIKE ? OR enrollment_no LIKE ? OR email LIKE ?
                ORDER BY name
                LIMIT 6
            `, [like, like, like]).then(([rows]) => rows),
            db.promise().query(`
                SELECT faculty_name AS title,
                       email AS reference,
                       department
                FROM faculty
                WHERE faculty_name LIKE ? OR email LIKE ? OR department LIKE ?
                ORDER BY faculty_name
                LIMIT 6
            `, [like, like, like]).then(([rows]) => rows),
            db.promise().query(`
                SELECT subject_name AS title,
                       subject_code AS reference,
                       branch AS department
                FROM subjects
                WHERE subject_name LIKE ? OR subject_code LIKE ? OR branch LIKE ?
                ORDER BY subject_name
                LIMIT 6
            `, [like, like, like]).then(([rows]) => rows)
        ]);
        const displayDepartment = (value) => {
            const department = String(value || "").trim().toUpperCase();
            return department === "CSE" ? "IT" : department;
        };
        const results = [
            ...studentRows.map((row) => ({
                type: "Student",
                title: row.title,
                detail: [row.reference, displayDepartment(row.department)].filter(Boolean).join(" · "),
                href: "students.html"
            })),
            ...facultyRows.map((row) => ({
                type: "Faculty",
                title: row.title,
                detail: [row.reference, displayDepartment(row.department)].filter(Boolean).join(" · "),
                href: "faculty.html"
            })),
            ...subjectRows.map((row) => ({
                type: "Subject",
                title: row.title,
                detail: [row.reference, displayDepartment(row.department)].filter(Boolean).join(" · "),
                href: "subjects.html"
            }))
        ].slice(0, 12);

        res.json(results);
    } catch (error) {
        console.error("Admin dashboard search error:", error);
        res.status(500).json({ message: "Failed to search ERP records" });
    }
});


module.exports = router;