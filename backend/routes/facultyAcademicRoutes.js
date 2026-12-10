const express = require('express');
const router = express.Router();
const db = require('../config/db');
const promiseDb = db.promise();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { canonicalBranchSql } = require('../utils/academic');
const {
    getDocumentPath,
    isPdfFile,
    receiveDocumentPdf,
    removeDocumentPdf
} = require('../middleware/documentUpload');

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

function isValidNotice(title, message) {
    return typeof title === 'string' &&
        title.trim().length > 0 &&
        title.trim().length <= 200 &&
        typeof message === 'string' &&
        message.trim().length > 0 &&
        message.length <= 10000;
}

async function validateUploadedPdf(req, res) {
    if (!req.file) return true;

    try {
        if (await isPdfFile(req.file.path)) return true;
    } catch (error) {
        console.error('Uploaded PDF verification error:', error);
        await removeDocumentPdf(req.file.filename);
        res.status(500).json({ message: 'Unable to verify uploaded PDF' });
        return false;
    }

    await removeDocumentPdf(req.file.filename);
    res.status(400).json({ message: 'Uploaded file is not a valid PDF' });
    return false;
}

async function discardUploadedPdf(req) {
    if (req.file) {
        await removeDocumentPdf(req.file.filename);
    }
}

function sendPdf(res, filename, downloadName) {
    const filePath = getDocumentPath(filename);
    if (!filePath) {
        return res.status(404).json({ message: 'PDF file is unavailable' });
    }

    res.download(filePath, downloadName, (error) => {
        if (error) {
            if (res.headersSent) {
                console.error('PDF download stream error:', error);
                return;
            }
            res.status(404).json({ message: 'PDF file is unavailable' });
        }
    });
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

async function getEnrolledStudentIds(subjectId) {
    const [students] = await promiseDb.query(
        `SELECT s.student_id
         FROM students s
         JOIN users u ON u.user_id = s.user_id
         JOIN subjects sub
           ON ${canonicalBranchSql('sub.branch')} =
              ${canonicalBranchSql('s.branch')}
          AND CAST(sub.semester AS UNSIGNED) =
              CAST(s.semester AS UNSIGNED)
         WHERE sub.subject_id = ?
           AND u.status = 'approved'
         ORDER BY s.student_id`,
        [subjectId]
    );

    return students;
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
            `SELECT n.notice_id, n.title, n.message, n.posted_by, n.posted_date,
                    n.subject_id, sub.subject_code, sub.subject_name,
                    n.attachment_file IS NOT NULL AS has_attachment,
                    n.user_id = ? AS can_edit
             FROM notices n
             LEFT JOIN subjects sub ON sub.subject_id = n.subject_id
             ORDER BY n.posted_date DESC, n.notice_id DESC`,
            [req.user.user_id]
        );
        res.json(notices);
    } catch (err) {
        console.error('Faculty notices error:', err);
        res.status(500).json({ message: 'Failed to load notices' });
    }
});

router.post('/notices', receiveDocumentPdf, async (req, res) => {
    const { subject_id, title, message } = req.body || {};
    const subjectId = Number(subject_id);

    if (!isPositiveInteger(subject_id) || !isValidNotice(title, message)) {
        await discardUploadedPdf(req);
        return res.status(400).json({
            message: 'Choose an assigned subject and enter a title and message'
        });
    }

    try {
        if (!(await hasAssignedSubject(req.user.faculty_id, subjectId))) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Assigned subject not found' });
        }
        if (!(await validateUploadedPdf(req, res))) return;

        await promiseDb.query(
            `INSERT INTO notices
                (title, message, posted_by, user_id, subject_id, attachment_file)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                title.trim(),
                message.trim(),
                req.user.name || 'Faculty',
                req.user.user_id,
                subjectId,
                req.file ? req.file.filename : null
            ]
        );

        res.status(201).json({ message: 'Notice posted successfully' });
    } catch (error) {
        await discardUploadedPdf(req);
        console.error('Faculty notice create error:', error);
        res.status(500).json({ message: 'Failed to post notice' });
    }
});

router.put('/notices/:noticeId', receiveDocumentPdf, async (req, res) => {
    const noticeId = Number(req.params.noticeId);
    const { subject_id, title, message, remove_attachment: removeAttachment } = req.body || {};
    const subjectId = Number(subject_id);
    const removeExistingPdf = removeAttachment === 'true';

    if (
        !isPositiveInteger(noticeId) ||
        !isPositiveInteger(subject_id) ||
        !isValidNotice(title, message) ||
        (req.file && removeExistingPdf)
    ) {
        await discardUploadedPdf(req);
        return res.status(400).json({ message: 'Enter valid notice details' });
    }

    let updated = false;
    try {
        if (!(await hasAssignedSubject(req.user.faculty_id, subjectId))) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Assigned subject not found' });
        }
        if (!(await validateUploadedPdf(req, res))) return;

        const [notices] = await promiseDb.query(
            `SELECT attachment_file
             FROM notices
             WHERE notice_id = ? AND user_id = ?`,
            [noticeId, req.user.user_id]
        );
        if (!notices.length) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Your notice was not found' });
        }

        const previousPdf = notices[0].attachment_file;
        const nextPdf = req.file
            ? req.file.filename
            : (removeExistingPdf ? null : previousPdf);
        await promiseDb.query(
            `UPDATE notices
             SET title = ?, message = ?, subject_id = ?, attachment_file = ?
             WHERE notice_id = ? AND user_id = ?`,
            [
                title.trim(),
                message.trim(),
                subjectId,
                nextPdf,
                noticeId,
                req.user.user_id
            ]
        );
        updated = true;

        if (previousPdf && previousPdf !== nextPdf &&
            !(await removeDocumentPdf(previousPdf))) {
            return res.status(500).json({
                message: 'Notice updated, but its previous PDF could not be removed'
            });
        }
        res.json({ message: 'Notice updated successfully' });
    } catch (error) {
        if (!updated) await discardUploadedPdf(req);
        console.error('Faculty notice update error:', error);
        res.status(500).json({ message: 'Failed to update notice' });
    }
});

router.get('/notices/:noticeId/attachment', async (req, res) => {
    const noticeId = Number(req.params.noticeId);
    if (!isPositiveInteger(noticeId)) {
        return res.status(400).json({ message: 'A valid notice ID is required' });
    }

    try {
        const [notices] = await promiseDb.query(
            'SELECT attachment_file FROM notices WHERE notice_id = ?',
            [noticeId]
        );
        if (!notices.length || !notices[0].attachment_file) {
            return res.status(404).json({ message: 'Notice PDF not found' });
        }
        return sendPdf(res, notices[0].attachment_file, `notice-${noticeId}.pdf`);
    } catch (error) {
        console.error('Faculty notice PDF error:', error);
        res.status(500).json({ message: 'Unable to load notice PDF' });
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

router.get('/subjects/:subjectId/attendance', async (req, res) => {
    const subjectId = Number(req.params.subjectId);
    const attendanceDate = req.query.date;

    if (!isPositiveInteger(req.params.subjectId) || !isValidDate(attendanceDate)) {
        return res.status(400).json({ message: 'A valid subject and attendance date are required' });
    }

    try {
        if (!(await hasAssignedSubject(req.user.faculty_id, subjectId))) {
            return res.status(404).json({ message: 'Assigned subject not found' });
        }

        const [students] = await promiseDb.query(
            `SELECT s.student_id, s.name, s.enrollment_no,
                    ar.status AS attendance_status,
                    COALESCE(legacy.total_classes, 0) +
                        COALESCE(live.total_classes, 0) AS total_classes,
                    COALESCE(legacy.attended_classes, 0) +
                        COALESCE(live.attended_classes, 0) AS attended_classes
             FROM students s
             JOIN users u ON u.user_id = s.user_id
             JOIN subjects sub
               ON ${canonicalBranchSql('sub.branch')} =
                  ${canonicalBranchSql('s.branch')}
              AND CAST(sub.semester AS UNSIGNED) =
                  CAST(s.semester AS UNSIGNED)
             LEFT JOIN attendance_sessions ats
               ON ats.subject_id = sub.subject_id
              AND ats.attendance_date = ?
             LEFT JOIN attendance_session_records ar
               ON ar.attendance_session_id = ats.attendance_session_id
              AND ar.student_id = s.student_id
             LEFT JOIN (
                SELECT subject_id, student_id,
                       SUM(total_classes) AS total_classes,
                       SUM(attended_classes) AS attended_classes
                FROM attendance
                GROUP BY subject_id, student_id
             ) legacy
               ON legacy.subject_id = sub.subject_id
              AND legacy.student_id = s.student_id
             LEFT JOIN (
                SELECT ats.subject_id, asr.student_id,
                       COUNT(*) AS total_classes,
                       SUM(asr.status = 'present') AS attended_classes
                FROM attendance_session_records asr
                JOIN attendance_sessions ats
                  ON ats.attendance_session_id = asr.attendance_session_id
                GROUP BY ats.subject_id, asr.student_id
             ) live
               ON live.subject_id = sub.subject_id
              AND live.student_id = s.student_id
             WHERE sub.subject_id = ?
               AND u.status = 'approved'
             ORDER BY s.name, s.student_id`,
            [attendanceDate, subjectId]
        );

        res.json(students);
    } catch (err) {
        console.error('Faculty attendance roster error:', err);
        res.status(500).json({ message: 'Failed to load attendance roster' });
    }
});

router.put('/attendance/session', async (req, res) => {
    const { subject_id, attendance_date: attendanceDate, records } = req.body || {};
    const subjectId = Number(subject_id);

    if (
        !isPositiveInteger(subject_id) ||
        !isValidDate(attendanceDate) ||
        !Array.isArray(records) ||
        records.length === 0 ||
        records.some((record) =>
            !record ||
            !isPositiveInteger(record.student_id) ||
            !['present', 'absent'].includes(record.status)
        )
    ) {
        return res.status(400).json({ message: 'Enter a subject, valid date, and attendance for every student' });
    }

    const studentIds = records.map((record) => Number(record.student_id));
    if (new Set(studentIds).size !== studentIds.length) {
        return res.status(400).json({ message: 'A student can only be marked once per attendance session' });
    }

    let connection;
    try {
        const facultyId = req.user.faculty_id;
        if (!(await hasAssignedSubject(facultyId, subjectId))) {
            return res.status(404).json({ message: 'Assigned subject not found' });
        }

        const enrolledStudents = await getEnrolledStudentIds(subjectId);
        const enrolledIds = enrolledStudents.map((student) => Number(student.student_id));
        if (
            enrolledIds.length !== studentIds.length ||
            enrolledIds.some((studentId) => !studentIds.includes(studentId))
        ) {
            return res.status(400).json({
                message: 'Attendance must include every approved student currently enrolled in the subject'
            });
        }

        connection = await promiseDb.getConnection();
        await connection.beginTransaction();
        await connection.query(
            `INSERT INTO attendance_sessions (faculty_id, subject_id, attendance_date)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP`,
            [facultyId, subjectId, attendanceDate]
        );

        const [sessions] = await connection.query(
            `SELECT attendance_session_id
             FROM attendance_sessions
            WHERE subject_id = ? AND attendance_date = ?
             FOR UPDATE`,
            [subjectId, attendanceDate]
        );
        if (!sessions.length) {
            throw new Error('Attendance session was not available after save');
        }

        const sessionId = sessions[0].attendance_session_id;
        await connection.query(
            'DELETE FROM attendance_session_records WHERE attendance_session_id = ?',
            [sessionId]
        );

        const placeholders = records.map(() => '(?, ?, ?)').join(', ');
        const values = records.flatMap((record) => [
            sessionId,
            Number(record.student_id),
            record.status
        ]);
        await connection.query(
            `INSERT INTO attendance_session_records
                (attendance_session_id, student_id, status)
             VALUES ${placeholders}`,
            values
        );

        await connection.commit();
        res.json({ message: 'Attendance saved for the selected date' });
    } catch (err) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Attendance save rollback error:', rollbackError);
            }
        }
        console.error('Attendance session save error:', err);
        res.status(500).json({ message: 'Failed to save attendance session' });
    } finally {
        if (connection) connection.release();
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
                a.attachment_file IS NOT NULL AS has_attachment,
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

router.get('/assignments/:assignmentId/attachment', async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    if (!isPositiveInteger(assignmentId)) {
        return res.status(400).json({ message: 'A valid assignment ID is required' });
    }

    try {
        const [assignments] = await promiseDb.query(
            `SELECT attachment_file
             FROM assignments
             WHERE assignment_id = ? AND faculty_id = ?`,
            [assignmentId, req.user.faculty_id]
        );
        if (!assignments.length || !assignments[0].attachment_file) {
            return res.status(404).json({ message: 'Assignment PDF not found' });
        }
        return sendPdf(res, assignments[0].attachment_file, `assignment-${assignmentId}.pdf`);
    } catch (error) {
        console.error('Faculty assignment PDF error:', error);
        res.status(500).json({ message: 'Unable to load assignment PDF' });
    }
});

router.post('/assignments', receiveDocumentPdf, async (req, res) => {
    const { subject_id, title, description, due_date } = req.body || {};
    const subjectId = Number(subject_id);
    const cleanTitle = typeof title === 'string' ? title.trim() : '';

    if (
        !isPositiveInteger(subject_id) ||
        !cleanTitle ||
        cleanTitle.length > 200 ||
        !isValidDate(due_date) ||
        (description !== undefined && description !== null && typeof description !== 'string')
    ) {
        await discardUploadedPdf(req);
        return res.status(400).json({ message: 'Enter a subject, title, and valid due date' });
    }

    let created = false;
    try {
        const facultyId = req.user.faculty_id;

        if (!(await hasAssignedSubject(facultyId, subjectId))) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Assigned subject not found' });
        }
        if (!(await validateUploadedPdf(req, res))) return;

        await promiseDb.query(
            `INSERT INTO assignments
                (subject_id, title, description, due_date, faculty_id, attachment_file)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                subjectId,
                cleanTitle,
                description ? description.trim() : null,
                due_date,
                facultyId,
                req.file ? req.file.filename : null
            ]
        );
        created = true;

        res.status(201).json({ message: 'Assignment added successfully' });
    } catch (err) {
        if (!created) await discardUploadedPdf(req);
        console.error('Assignment save error:', err);
        res.status(500).json({ message: 'Failed to add assignment' });
    }
});

router.put('/assignments/:assignmentId', receiveDocumentPdf, async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const {
        subject_id,
        title,
        description,
        due_date,
        remove_attachment: removeAttachment
    } = req.body || {};
    const subjectId = Number(subject_id);
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const removeExistingPdf = removeAttachment === 'true';

    if (
        !isPositiveInteger(assignmentId) ||
        !isPositiveInteger(subject_id) ||
        !cleanTitle ||
        cleanTitle.length > 200 ||
        !isValidDate(due_date) ||
        (description !== undefined && description !== null && typeof description !== 'string') ||
        (req.file && removeExistingPdf)
    ) {
        await discardUploadedPdf(req);
        return res.status(400).json({ message: 'Enter valid assignment details' });
    }

    let updated = false;
    try {
        const facultyId = req.user.faculty_id;
        if (!(await hasAssignedSubject(facultyId, subjectId))) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Assigned subject not found' });
        }
        if (!(await validateUploadedPdf(req, res))) return;

        const [existing] = await promiseDb.query(
            `SELECT attachment_file FROM assignments
             WHERE assignment_id = ? AND faculty_id = ?`,
            [assignmentId, facultyId]
        );
        if (existing.length === 0) {
            await discardUploadedPdf(req);
            return res.status(404).json({ message: 'Assignment not found' });
        }

        const previousPdf = existing[0].attachment_file;
        const nextPdf = req.file
            ? req.file.filename
            : (removeExistingPdf ? null : previousPdf);
        await promiseDb.query(
            `UPDATE assignments
             SET subject_id = ?, title = ?, description = ?, due_date = ?,
                 attachment_file = ?
             WHERE assignment_id = ? AND faculty_id = ?`,
            [
                subjectId,
                cleanTitle,
                typeof description === 'string' && description.trim()
                    ? description.trim()
                    : null,
                due_date,
                nextPdf,
                assignmentId,
                facultyId
            ]
        );
        updated = true;

        if (previousPdf && previousPdf !== nextPdf &&
            !(await removeDocumentPdf(previousPdf))) {
            return res.status(500).json({
                message: 'Assignment updated, but its previous PDF could not be removed'
            });
        }

        res.json({ message: 'Assignment updated successfully' });
    } catch (err) {
        if (!updated) await discardUploadedPdf(req);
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
        const [assignments] = await promiseDb.query(
            `SELECT attachment_file FROM assignments
             WHERE assignment_id = ? AND faculty_id = ?`,
            [assignmentId, req.user.faculty_id]
        );
        if (!assignments.length) {
            return res.status(404).json({ message: 'Assignment not found' });
        }

        const [result] = await promiseDb.query(
            'DELETE FROM assignments WHERE assignment_id = ? AND faculty_id = ?',
            [assignmentId, req.user.faculty_id]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ message: 'Assignment not found' });
        }
        if (assignments[0].attachment_file &&
            !(await removeDocumentPdf(assignments[0].attachment_file))) {
            return res.status(500).json({
                message: 'Assignment deleted, but its PDF could not be removed'
            });
        }
        res.json({ message: 'Assignment deleted successfully' });
    } catch (err) {
        console.error('Assignment delete error:', err);
        res.status(500).json({ message: 'Failed to delete assignment' });
    }
});

module.exports = router;
