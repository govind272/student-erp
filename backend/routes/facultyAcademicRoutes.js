const express = require('express');
const router = express.Router();
const db = require('../config/db');
const promiseDb = db.promise();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { canonicalBranchSql } = require('../utils/academic');

router.use(auth, requireRole('faculty'));

function isPositiveInteger(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;
}

async function hasAssignedSubject(facultyId, subjectId) {
    const [subjects] = await promiseDb.query(
        'SELECT 1 FROM faculty_subject WHERE faculty_id = ? AND subject_id = ?',
        [facultyId, subjectId]
    );

    return subjects.length > 0;
}

async function hasEnrolledStudent(facultyId, subjectId, studentId) {
    const [students] = await promiseDb.query(
        `SELECT 1
         FROM students s
         JOIN users u ON u.user_id = s.user_id
         JOIN subjects sub
           ON ${canonicalBranchSql('sub.branch')} =
              ${canonicalBranchSql('s.branch')}
          AND CAST(sub.semester AS UNSIGNED) =
              CAST(s.semester AS UNSIGNED)
         JOIN faculty_subject fs ON fs.subject_id = sub.subject_id
         WHERE fs.faculty_id = ?
           AND sub.subject_id = ?
           AND s.student_id = ?
           AND u.status = 'approved'`,
        [facultyId, subjectId, studentId]
    );

    return students.length > 0;
}

router.get('/subjects', async (req, res) => {
    try {
        const [subjects] = await promiseDb.query(
            `SELECT s.subject_id, s.subject_code, s.subject_name,
                    ${canonicalBranchSql('s.branch')} AS branch, s.semester
             FROM faculty_subject fs
             JOIN subjects s ON s.subject_id = fs.subject_id
             WHERE fs.faculty_id = ?
             ORDER BY s.subject_name`,
            [req.user.faculty_id]
        );

        res.json(subjects);
    } catch (err) {
        console.error('Faculty subjects error:', err);
        res.status(500).json({ message: 'Failed to load faculty subjects' });
    }
});

router.get('/notices', async (req, res) => {
    try {
        const [notices] = await promiseDb.query(
            `SELECT notice_id, title, message, posted_by, posted_date
             FROM notices
             ORDER BY posted_date DESC, notice_id DESC`
        );
        res.json(notices);
    } catch (err) {
        console.error('Faculty notices error:', err);
        res.status(500).json({ message: 'Failed to load notices' });
    }
});

router.get('/timetable', async (req, res) => {
    try {
        const [timetable] = await promiseDb.query(
            `SELECT t.timetable_id, ${canonicalBranchSql('t.branch')} AS branch,
                    t.year, t.day_of_week,
                    t.start_time, t.end_time, t.room_no,
                    s.subject_code, s.subject_name
             FROM timetable t
             JOIN subjects s ON s.subject_id = t.subject_id
             JOIN faculty_subject fs ON fs.subject_id = t.subject_id
             WHERE fs.faculty_id = ?
             ORDER BY t.branch, t.year,
                      FIELD(t.day_of_week, 'Monday', 'Tuesday', 'Wednesday',
                            'Thursday', 'Friday', 'Saturday'),
                      t.start_time`,
            [req.user.faculty_id]
        );
        res.json(timetable);
    } catch (err) {
        console.error('Faculty timetable error:', err);
        res.status(500).json({ message: 'Failed to load faculty timetable' });
    }
});

router.get('/subjects/:subjectId/students', async (req, res) => {
    const { subjectId } = req.params;

    if (!isPositiveInteger(subjectId)) {
        return res.status(400).json({ message: 'A valid subject ID is required' });
    }

    try {
        const assigned = await hasAssignedSubject(req.user.faculty_id, Number(subjectId));

        if (!assigned) {
            return res.status(404).json({ message: 'Assigned subject not found' });
        }

        const [students] = await promiseDb.query(
            `SELECT
                s.student_id,
                s.name,
                s.enrollment_no,
                a.total_classes,
                a.attended_classes,
                m.internal_marks,
                m.external_marks
             FROM students s
             JOIN users u ON u.user_id = s.user_id
             JOIN subjects sub
                ON ${canonicalBranchSql('sub.branch')} =
                   ${canonicalBranchSql('s.branch')}
                AND CAST(sub.semester AS UNSIGNED) =
                    CAST(s.semester AS UNSIGNED)
             LEFT JOIN attendance a
                ON a.student_id = s.student_id
                AND a.subject_id = sub.subject_id
                AND a.faculty_id = ?
             LEFT JOIN marks m
                ON m.student_id = s.student_id
                AND m.subject_id = sub.subject_id
                AND m.faculty_id = ?
             WHERE sub.subject_id = ?
               AND u.status = 'approved'
             ORDER BY s.name, s.student_id`,
            [req.user.faculty_id, req.user.faculty_id, Number(subjectId)]
        );

        res.json(students);
    } catch (err) {
        console.error('Faculty student roster error:', err);
        res.status(500).json({ message: 'Failed to load subject students' });
    }
});

router.post('/attendance', async (req, res) => {
    const { subject_id, student_id, total_classes, attended_classes } = req.body || {};
    const subjectId = Number(subject_id);
    const studentId = Number(student_id);

    if (
        !isPositiveInteger(subject_id) ||
        !isPositiveInteger(student_id) ||
        !Number.isSafeInteger(total_classes) ||
        !Number.isSafeInteger(attended_classes) ||
        total_classes < 0 ||
        attended_classes < 0 ||
        attended_classes > total_classes
    ) {
        return res.status(400).json({ message: 'Enter valid attendance totals' });
    }

    try {
        const facultyId = req.user.faculty_id;

        if (!(await hasEnrolledStudent(facultyId, subjectId, studentId))) {
            return res.status(404).json({ message: 'Student is not enrolled in this assigned subject' });
        }

        const [existing] = await promiseDb.query(
            `SELECT attendance_id
             FROM attendance
             WHERE faculty_id = ? AND subject_id = ? AND student_id = ?
             ORDER BY attendance_id
             LIMIT 1`,
            [facultyId, subjectId, studentId]
        );

        if (existing.length > 0) {
            await promiseDb.query(
                `UPDATE attendance
                 SET total_classes = ?, attended_classes = ?
                 WHERE attendance_id = ?`,
                [total_classes, attended_classes, existing[0].attendance_id]
            );
        } else {
            await promiseDb.query(
                `INSERT INTO attendance
                    (student_id, subject_id, total_classes, attended_classes, faculty_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [studentId, subjectId, total_classes, attended_classes, facultyId]
            );
        }

        res.json({ message: 'Attendance totals saved successfully' });
    } catch (err) {
        console.error('Attendance save error:', err);
        res.status(500).json({ message: 'Failed to save attendance totals' });
    }
});

router.post('/marks', async (req, res) => {
    const { subject_id, student_id, internal_marks, external_marks } = req.body || {};
    const subjectId = Number(subject_id);
    const studentId = Number(student_id);
    const markValues = [internal_marks, external_marks];
    const validMarks = markValues.every((value) => {
        if (value === null) {
            return true;
        }

        return typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0 &&
            value <= 999.99 &&
            Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
    });

    if (
        !isPositiveInteger(subject_id) ||
        !isPositiveInteger(student_id) ||
        !validMarks ||
        markValues.every((value) => value === null)
    ) {
        return res.status(400).json({ message: 'Enter valid internal or external marks' });
    }

    try {
        const facultyId = req.user.faculty_id;

        if (!(await hasEnrolledStudent(facultyId, subjectId, studentId))) {
            return res.status(404).json({ message: 'Student is not enrolled in this assigned subject' });
        }

        const [existing] = await promiseDb.query(
            `SELECT mark_id
             FROM marks
             WHERE faculty_id = ? AND subject_id = ? AND student_id = ?
             ORDER BY mark_id
             LIMIT 1`,
            [facultyId, subjectId, studentId]
        );

        if (existing.length > 0) {
            await promiseDb.query(
                `UPDATE marks
                 SET internal_marks = ?, external_marks = ?
                 WHERE mark_id = ?`,
                [internal_marks, external_marks, existing[0].mark_id]
            );
        } else {
            await promiseDb.query(
                `INSERT INTO marks
                    (student_id, subject_id, internal_marks, external_marks, faculty_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [studentId, subjectId, internal_marks, external_marks, facultyId]
            );
        }

        res.json({ message: 'Marks saved successfully' });
    } catch (err) {
        console.error('Marks save error:', err);
        res.status(500).json({ message: 'Failed to save marks' });
    }
});

router.get('/assignments', async (req, res) => {
    try {
        const [assignments] = await promiseDb.query(
            `SELECT
                a.assignment_id,
                a.subject_id,
                a.title,
                a.description,
                a.due_date,
                a.created_at,
                s.subject_code,
                s.subject_name
             FROM assignments a
             JOIN subjects s ON s.subject_id = a.subject_id
             WHERE a.faculty_id = ?
             ORDER BY a.due_date, a.assignment_id DESC`,
            [req.user.faculty_id]
        );

        res.json(assignments);
    } catch (err) {
        console.error('Faculty assignments error:', err);
        res.status(500).json({ message: 'Failed to load assignments' });
    }
});

router.post('/assignments', async (req, res) => {
    const { subject_id, title, description, due_date } = req.body || {};
    const subjectId = Number(subject_id);
    const cleanTitle = typeof title === 'string' ? title.trim() : '';

    if (
        !isPositiveInteger(subject_id) ||
        !cleanTitle ||
        cleanTitle.length > 200 ||
        !isValidDate(due_date)
    ) {
        return res.status(400).json({ message: 'Enter a subject, title, and valid due date' });
    }

    if (description !== undefined && description !== null && typeof description !== 'string') {
        return res.status(400).json({ message: 'Description must be text' });
    }

    try {
        const facultyId = req.user.faculty_id;

        if (!(await hasAssignedSubject(facultyId, subjectId))) {
            return res.status(404).json({ message: 'Assigned subject not found' });
        }

        await promiseDb.query(
            `INSERT INTO assignments (subject_id, title, description, due_date, faculty_id)
             VALUES (?, ?, ?, ?, ?)`,
            [subjectId, cleanTitle, description ? description.trim() : null, due_date, facultyId]
        );

        res.status(201).json({ message: 'Assignment added successfully' });
    } catch (err) {
        console.error('Assignment save error:', err);
        res.status(500).json({ message: 'Failed to add assignment' });
    }
});

router.put('/assignments/:assignmentId', async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const { subject_id, title, description, due_date } = req.body || {};
    const subjectId = Number(subject_id);
    const cleanTitle = typeof title === 'string' ? title.trim() : '';

    if (
        !isPositiveInteger(assignmentId) ||
        !isPositiveInteger(subject_id) ||
        !cleanTitle ||
        cleanTitle.length > 200 ||
        !isValidDate(due_date) ||
        (description !== undefined && description !== null && typeof description !== 'string')
    ) {
        return res.status(400).json({ message: 'Enter valid assignment details' });
    }

    try {
        const facultyId = req.user.faculty_id;
        if (!(await hasAssignedSubject(facultyId, subjectId))) {
            return res.status(404).json({ message: 'Assigned subject not found' });
        }

        const [existing] = await promiseDb.query(
            'SELECT assignment_id FROM assignments WHERE assignment_id = ? AND faculty_id = ?',
            [assignmentId, facultyId]
        );
        if (existing.length === 0) {
            return res.status(404).json({ message: 'Assignment not found' });
        }

        await promiseDb.query(
            `UPDATE assignments
             SET subject_id = ?, title = ?, description = ?, due_date = ?
             WHERE assignment_id = ? AND faculty_id = ?`,
            [
                subjectId,
                cleanTitle,
                typeof description === 'string' && description.trim()
                    ? description.trim()
                    : null,
                due_date,
                assignmentId,
                facultyId
            ]
        );

        res.json({ message: 'Assignment updated successfully' });
    } catch (err) {
        console.error('Assignment update error:', err);
        res.status(500).json({ message: 'Failed to update assignment' });
    }
});

router.delete('/assignments/:assignmentId', async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    if (!isPositiveInteger(assignmentId)) {
        return res.status(400).json({ message: 'A valid assignment ID is required' });
    }

    try {
        const [result] = await promiseDb.query(
            'DELETE FROM assignments WHERE assignment_id = ? AND faculty_id = ?',
            [assignmentId, req.user.faculty_id]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ message: 'Assignment not found' });
        }
        res.json({ message: 'Assignment deleted successfully' });
    } catch (err) {
        console.error('Assignment delete error:', err);
        res.status(500).json({ message: 'Failed to delete assignment' });
    }
});

module.exports = router;
