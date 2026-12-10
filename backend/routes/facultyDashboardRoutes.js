const express = require('express');
const router = express.Router();
const db = require('../config/db');
const promiseDb = db.promise();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { canonicalBranchSql } = require('../utils/academic');

// GET /api/faculty-dashboard/stats
router.get('/stats', auth, requireRole('faculty'), async (req, res) => {
    try {
        const facultyId = req.user.faculty_id;

        // 1. My Subjects
        const [subjects] = await promiseDb.query(
            'SELECT COUNT(*) AS total FROM faculty_subject WHERE faculty_id = ?',
            [facultyId]
        );

        // 2. Total Students (unique across assigned subjects)
        const [students] = await promiseDb.query(
            `SELECT COUNT(DISTINCT s.student_id) AS total
             FROM students s
             JOIN users u ON u.user_id = s.user_id
             WHERE u.status = 'approved'
               AND EXISTS (
                    SELECT 1
                    FROM subjects sub
                    JOIN faculty_subject fs ON fs.subject_id = sub.subject_id
                    WHERE fs.faculty_id = ?
                      AND ${canonicalBranchSql('sub.branch')} =
                          ${canonicalBranchSql('s.branch')}
                      AND CAST(sub.semester AS UNSIGNED) =
                          CAST(s.semester AS UNSIGNED)
               )`,
            [facultyId]
        );

        // 3. Today's Classes
        const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
        const [todayClasses] = await promiseDb.query(
            `SELECT COUNT(*) AS total
             FROM timetable t
             JOIN faculty_subject fs ON fs.subject_id = t.subject_id
             WHERE fs.faculty_id = ? AND t.day_of_week = ?`,
            [facultyId, today]
        );

        // 4. Pending Attendance
        const [pending] = await promiseDb.query(
            `SELECT COUNT(DISTINCT fs.subject_id) AS total
             FROM faculty_subject fs
             JOIN subjects sub ON sub.subject_id = fs.subject_id
             JOIN students s
                ON ${canonicalBranchSql('s.branch')} =
                   ${canonicalBranchSql('sub.branch')}
                AND CAST(s.semester AS UNSIGNED) =
                    CAST(sub.semester AS UNSIGNED)
             JOIN users u ON u.user_id = s.user_id
             LEFT JOIN attendance a
                ON a.subject_id = sub.subject_id
                AND a.student_id = s.student_id
                AND a.faculty_id = fs.faculty_id
             LEFT JOIN attendance_sessions ats
                ON ats.subject_id = sub.subject_id
             LEFT JOIN attendance_session_records asr
                ON asr.attendance_session_id = ats.attendance_session_id
                AND asr.student_id = s.student_id
             WHERE fs.faculty_id = ?
               AND u.status = 'approved'
               AND a.attendance_id IS NULL
               AND asr.student_id IS NULL`,
            [facultyId]
        );

        res.json({
            totalSubjects: subjects[0].total,
            totalStudents: students[0].total,
            todayClasses: todayClasses[0].total,
            pendingAttendance: pending[0].total
        });

    } catch (err) {
        console.error('Stats error:', err);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;