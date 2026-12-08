const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET /api/faculty-dashboard/stats
router.get('/stats', auth, async (req, res) => {
    try {
        const facultyId = req.user.faculty_id;

        // 1. My Subjects
        const [subjects] = await db.query(
            'SELECT COUNT(*) AS total FROM faculty_subject WHERE faculty_id = ?',
            [facultyId]
        );

        // 2. Total Students (unique across assigned subjects)
        const [students] = await db.query(
            `SELECT COUNT(DISTINCT s.student_id) AS total
             FROM students s
             WHERE (LOWER(s.branch), s.semester) IN (
                SELECT LOWER(sub.branch), sub.semester
                FROM subjects sub
                JOIN faculty_subject fs ON fs.subject_id = sub.subject_id
                WHERE fs.faculty_id = ?
             )`,
            [facultyId]
        );

        // 3. Today's Classes
        const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
        const [todayClasses] = await db.query(
            `SELECT COUNT(*) AS total
             FROM timetable t
             JOIN faculty_subject fs ON fs.subject_id = t.subject_id
             WHERE fs.faculty_id = ? AND t.day_of_week = ?`,
            [facultyId, today]
        );

        // 4. Pending Attendance
        const [pending] = await db.query(
            `SELECT COUNT(*) AS total
             FROM faculty_subject fs
             WHERE fs.faculty_id = ?
             AND fs.subject_id NOT IN (
                SELECT subject_id FROM attendance WHERE faculty_id = ?
             )`,
            [facultyId, facultyId]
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