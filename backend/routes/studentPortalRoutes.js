const express = require('express');
const path = require('path');
const db = require('../config/db');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const {
    canonicalBranchSql
} = require('../utils/academic');
const { getDocumentPath } = require('../middleware/documentUpload');
const {
    receiveAchievementPdf,
    isPdfFile,
    removeAchievementPdf,
    uploadDirectory
} = require('../middleware/achievementUpload');

const router = express.Router();
const promiseDb = db.promise();

router.use(auth, requireRole('student'));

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

function normalizeCertificateLink(value) {
    if (value === undefined || value === null || value === '') {
        return { valid: true, link: null };
    }
    if (typeof value !== 'string' || value.trim().length > 2048) {
        return { valid: false, link: null };
    }

    try {
        const url = new URL(value.trim());
        if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
            return { valid: false, link: null };
        }
        return { valid: true, link: url.toString() };
    } catch (error) {
        return { valid: false, link: null };
    }
}

async function rejectAchievement(req, res, status, message) {
    await removeAchievementPdf(req.file);
    return res.status(status).json({ message });
}

function validateAchievementInput(body = {}) {
    body = body && typeof body === 'object' ? body : {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const linkResult = normalizeCertificateLink(body.certificate_link);

    if (
        !title ||
        title.length > 200 ||
        !category ||
        category.length > 100 ||
        !isValidDate(body.achievement_date) ||
        !description ||
        description.length > 10000
    ) {
        return {
            message: 'Enter a title, category, valid achievement date, and description (up to 10,000 characters)'
        };
    }

    if (!linkResult.valid) {
        return { message: 'Enter a valid HTTP or HTTPS certificate link' };
    }

    return {
        values: {
            title,
            category,
            achievement_date: body.achievement_date,
            description,
            certificate_link: linkResult.link
        }
    };
}

async function validateAchievementPdf(req, res) {
    if (!req.file) return true;

    try {
        if (!(await isPdfFile(req.file.path))) {
            await rejectAchievement(req, res, 400, 'The uploaded file is not a valid PDF');
            return false;
        }
        return true;
    } catch (error) {
        console.error('Achievement PDF validation error:', error);
        await rejectAchievement(req, res, 500, 'Unable to validate certificate PDF');
        return false;
    }
}

async function removeStoredAchievementPdf(fileName) {
    if (!fileName) return true;
    if (!/^[a-f0-9]{32}\.pdf$/i.test(fileName)) {
        console.error('Invalid stored achievement certificate filename');
        return false;
    }
    return removeAchievementPdf({
        path: path.join(uploadDirectory, fileName)
    });
}

function sendDocumentPdf(res, filename, downloadName) {
    const filePath = getDocumentPath(filename);
    if (!filePath) {
        return res.status(404).json({ message: 'PDF file is unavailable' });
    }

    res.download(filePath, downloadName, (error) => {
        if (error) {
            if (res.headersSent) {
                console.error('Student PDF download stream error:', error);
                return;
            }
            res.status(404).json({ message: 'PDF file is unavailable' });
        }
    });
}

router.get('/profile', async (req, res) => {
    try {
        const [students] = await promiseDb.query(
            `SELECT student_id, name, enrollment_no, email, phone, branch, semester, year
             FROM students
             WHERE user_id = ? AND student_id = ?
             LIMIT 1`,
            [req.user.user_id, req.user.student_id]
        );

        if (students.length === 0) {
            return res.status(404).json({ message: 'Student profile not found' });
        }

        res.json(students[0]);
    } catch (error) {
        console.error('Student profile error:', error);
        res.status(500).json({ message: 'Unable to load student profile' });
    }
});

router.get('/subjects', async (req, res) => {
    try {
        const [subjects] = await promiseDb.query(
            `SELECT sub.subject_id, sub.subject_code, sub.subject_name,
                    ${canonicalBranchSql('sub.branch')} AS branch,
                    sub.semester, sub.credits
             FROM students student
             JOIN users account
               ON account.user_id = student.user_id
              AND account.status = 'approved'
             JOIN subjects sub
               ON ${canonicalBranchSql('sub.branch')} =
                  ${canonicalBranchSql('student.branch')}
              AND CAST(sub.semester AS UNSIGNED) =
                  CAST(student.semester AS UNSIGNED)
             WHERE student.student_id = ?
               AND student.user_id = ?
             ORDER BY sub.subject_code, sub.subject_name`,
            [req.user.student_id, req.user.user_id]
        );
        res.json(subjects);
    } catch (error) {
        console.error('Student subjects error:', error);
        res.status(500).json({ message: 'Unable to load your subjects' });
    }
});

router.get('/achievements', async (req, res) => {
    try {
        const [achievements] = await promiseDb.query(
            `SELECT achievement_id, title, category,
                    DATE_FORMAT(achievement_date, '%Y-%m-%d') AS achievement_date,
                    description, certificate_link,
                    certificate_file IS NOT NULL AS has_certificate,
                    created_at
             FROM student_achievements
             WHERE student_id = ?
             ORDER BY achievement_date DESC, achievement_id DESC`,
            [req.user.student_id]
        );
        res.json(achievements);
    } catch (error) {
        console.error('Student achievements error:', error);
        res.status(500).json({ message: 'Unable to load achievements' });
    }
});

router.post('/achievements', receiveAchievementPdf, async (req, res) => {
    const input = validateAchievementInput(req.body);
    if (input.message) {
        return rejectAchievement(req, res, 400, input.message);
    }
    if (!(await validateAchievementPdf(req, res))) return;

    try {
        const [result] = await promiseDb.query(
            `INSERT INTO student_achievements
                (student_id, title, category, achievement_date, description,
                 certificate_link, certificate_file)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.student_id,
                input.values.title,
                input.values.category,
                input.values.achievement_date,
                input.values.description,
                input.values.certificate_link,
                req.file ? req.file.filename : null
            ]
        );
        res.status(201).json({
            message: 'Achievement submitted successfully',
            achievement_id: result.insertId
        });
    } catch (error) {
        await removeAchievementPdf(req.file);
        console.error('Achievement save error:', error);
        res.status(500).json({ message: 'Unable to save achievement' });
    }
});

router.put('/achievements/:achievementId', receiveAchievementPdf, async (req, res) => {
    const achievementId = Number(req.params.achievementId);
    if (!Number.isSafeInteger(achievementId) || achievementId < 1) {
        return rejectAchievement(req, res, 400, 'A valid achievement ID is required');
    }

    const input = validateAchievementInput(req.body);
    if (input.message) {
        return rejectAchievement(req, res, 400, input.message);
    }
    if (!(await validateAchievementPdf(req, res))) return;

    let connection;
    let previousCertificate = null;
    let updatedCertificate = null;
    try {
        connection = await promiseDb.getConnection();
        await connection.beginTransaction();

        const [achievements] = await connection.query(
            `SELECT certificate_file
             FROM student_achievements
             WHERE achievement_id = ? AND student_id = ?
             FOR UPDATE`,
            [achievementId, req.user.student_id]
        );
        if (!achievements.length) {
            await connection.rollback();
            return rejectAchievement(req, res, 404, 'Achievement not found');
        }

        previousCertificate = achievements[0].certificate_file;
        const removeCertificate = req.body.remove_certificate === 'true';
        updatedCertificate = req.file
            ? req.file.filename
            : removeCertificate
                ? null
                : previousCertificate;

        await connection.query(
            `UPDATE student_achievements
             SET title = ?, category = ?, achievement_date = ?, description = ?,
                 certificate_link = ?, certificate_file = ?
             WHERE achievement_id = ? AND student_id = ?`,
            [
                input.values.title,
                input.values.category,
                input.values.achievement_date,
                input.values.description,
                input.values.certificate_link,
                updatedCertificate,
                achievementId,
                req.user.student_id
            ]
        );

        await connection.commit();
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Achievement update rollback error:', rollbackError);
            }
        }
        await removeAchievementPdf(req.file);
        console.error('Achievement update error:', error);
        return res.status(500).json({ message: 'Unable to update achievement' });
    } finally {
        if (connection) connection.release();
    }

    if (
        previousCertificate &&
        previousCertificate !== updatedCertificate &&
        !(await removeStoredAchievementPdf(previousCertificate))
    ) {
        return res.status(500).json({
            message: 'Achievement updated, but its previous certificate file could not be removed'
        });
    }

    res.json({
        message: 'Achievement updated successfully',
        achievement_id: achievementId
    });
});

router.delete('/achievements/:achievementId', async (req, res) => {
    const achievementId = Number(req.params.achievementId);
    if (!Number.isSafeInteger(achievementId) || achievementId < 1) {
        return res.status(400).json({ message: 'A valid achievement ID is required' });
    }

    let connection;
    let certificateFile = null;
    try {
        connection = await promiseDb.getConnection();
        await connection.beginTransaction();

        const [achievements] = await connection.query(
            `SELECT certificate_file
             FROM student_achievements
             WHERE achievement_id = ? AND student_id = ?
             FOR UPDATE`,
            [achievementId, req.user.student_id]
        );
        if (!achievements.length) {
            await connection.rollback();
            return res.status(404).json({ message: 'Achievement not found' });
        }

        certificateFile = achievements[0].certificate_file;
        const [result] = await connection.query(
            `DELETE FROM student_achievements
             WHERE achievement_id = ? AND student_id = ?`,
            [achievementId, req.user.student_id]
        );
        if (!result.affectedRows) {
            throw new Error('Achievement disappeared during deletion');
        }

        await connection.commit();
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Achievement delete rollback error:', rollbackError);
            }
        }
        console.error('Achievement delete error:', error);
        return res.status(500).json({ message: 'Unable to delete achievement' });
    } finally {
        if (connection) connection.release();
    }

    if (!(await removeStoredAchievementPdf(certificateFile))) {
        return res.status(500).json({
            message: 'Achievement deleted, but its certificate file could not be removed'
        });
    }

    res.json({ message: 'Achievement deleted successfully' });
});

router.get('/notices', async (req, res) => {
    try {
        const [notices] = await promiseDb.query(
            `SELECT n.notice_id, n.title, n.message, n.posted_by, n.posted_date,
                    sub.subject_code, sub.subject_name,
                    n.attachment_file IS NOT NULL AS has_attachment
             FROM notices n
             LEFT JOIN subjects sub ON sub.subject_id = n.subject_id
             WHERE n.subject_id IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM students student
                    JOIN subjects enrolled
                      ON ${canonicalBranchSql('enrolled.branch')} =
                         ${canonicalBranchSql('student.branch')}
                     AND CAST(enrolled.semester AS UNSIGNED) =
                         CAST(student.semester AS UNSIGNED)
                    WHERE student.student_id = ?
                      AND enrolled.subject_id = n.subject_id
                )
             ORDER BY n.posted_date DESC, n.notice_id DESC`,
            [req.user.student_id]
        );
        res.json(notices);
    } catch (error) {
        console.error('Student notices error:', error);
        res.status(500).json({ message: 'Unable to load notices' });
    }
});

router.get('/notices/:noticeId/attachment', async (req, res) => {
    const noticeId = Number(req.params.noticeId);
    if (!Number.isSafeInteger(noticeId) || noticeId < 1) {
        return res.status(400).json({ message: 'A valid notice ID is required' });
    }

    try {
        const [notices] = await promiseDb.query(
            `SELECT n.attachment_file
             FROM notices n
             WHERE n.notice_id = ?
               AND n.attachment_file IS NOT NULL
               AND (
                    n.subject_id IS NULL
                    OR EXISTS (
                        SELECT 1
                        FROM students student
                        JOIN subjects enrolled
                          ON ${canonicalBranchSql('enrolled.branch')} =
                             ${canonicalBranchSql('student.branch')}
                         AND CAST(enrolled.semester AS UNSIGNED) =
                             CAST(student.semester AS UNSIGNED)
                        WHERE student.student_id = ?
                          AND enrolled.subject_id = n.subject_id
                    )
               )`,
            [noticeId, req.user.student_id]
        );
        if (!notices.length) {
            return res.status(404).json({ message: 'Notice PDF not found' });
        }
        return sendDocumentPdf(res, notices[0].attachment_file, `notice-${noticeId}.pdf`);
    } catch (error) {
        console.error('Student notice PDF error:', error);
        res.status(500).json({ message: 'Unable to load notice PDF' });
    }
});

router.get('/attendance', async (req, res) => {
    try {
        const [attendance] = await promiseDb.query(
            `SELECT sub.subject_code,
                    sub.subject_name,
                    COALESCE(legacy.total_classes, 0) +
                        COALESCE(live.total_classes, 0) AS total_classes,
                    COALESCE(legacy.attended_classes, 0) +
                        COALESCE(live.attended_classes, 0) AS attended_classes
             FROM subjects sub
             LEFT JOIN (
                SELECT subject_id,
                       SUM(total_classes) AS total_classes,
                       SUM(attended_classes) AS attended_classes
                FROM attendance
                WHERE student_id = ?
                GROUP BY subject_id
             ) legacy ON legacy.subject_id = sub.subject_id
             LEFT JOIN (
                SELECT ats.subject_id,
                       COUNT(*) AS total_classes,
                       SUM(asr.status = 'present') AS attended_classes
                FROM attendance_session_records asr
                JOIN attendance_sessions ats
                  ON ats.attendance_session_id = asr.attendance_session_id
                WHERE asr.student_id = ?
                GROUP BY ats.subject_id
             ) live ON live.subject_id = sub.subject_id
             WHERE legacy.subject_id IS NOT NULL OR live.subject_id IS NOT NULL
             ORDER BY sub.subject_name`,
            [req.user.student_id, req.user.student_id]
        );
        res.json(attendance);
    } catch (error) {
        console.error('Student attendance error:', error);
        res.status(500).json({ message: 'Unable to load attendance' });
    }
});

router.get('/results', async (req, res) => {
    try {
        const [results] = await promiseDb.query(
            `SELECT s.subject_code, s.subject_name, m.internal_marks, m.external_marks
             FROM marks m
             JOIN subjects s ON s.subject_id = m.subject_id
             WHERE m.student_id = ?
             ORDER BY s.subject_name`,
            [req.user.student_id]
        );
        res.json(results);
    } catch (error) {
        console.error('Student results error:', error);
        res.status(500).json({ message: 'Unable to load results' });
    }
});

router.get('/assignments', async (req, res) => {
    try {
        const [assignments] = await promiseDb.query(
            `SELECT a.assignment_id, a.title, a.description, a.due_date,
                    a.attachment_file IS NOT NULL AS has_attachment,
                    s.subject_code, s.subject_name
             FROM assignments a
             JOIN subjects s ON s.subject_id = a.subject_id
             JOIN students student
               ON ${canonicalBranchSql('student.branch')} =
                  ${canonicalBranchSql('s.branch')}
              AND CAST(student.semester AS UNSIGNED) =
                  CAST(s.semester AS UNSIGNED)
             WHERE student.student_id = ?
             ORDER BY a.due_date, a.assignment_id DESC`,
            [req.user.student_id]
        );
        res.json(assignments);
    } catch (error) {
        console.error('Student assignments error:', error);
        res.status(500).json({ message: 'Unable to load assignments' });
    }
});

router.get('/assignments/:assignmentId/attachment', async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    if (!Number.isSafeInteger(assignmentId) || assignmentId < 1) {
        return res.status(400).json({ message: 'A valid assignment ID is required' });
    }

    try {
        const [assignments] = await promiseDb.query(
            `SELECT a.attachment_file
             FROM assignments a
             JOIN subjects s ON s.subject_id = a.subject_id
             WHERE a.assignment_id = ?
               AND a.attachment_file IS NOT NULL
               AND EXISTS (
                    SELECT 1
                    FROM students student
                    WHERE student.student_id = ?
                      AND ${canonicalBranchSql('student.branch')} =
                          ${canonicalBranchSql('s.branch')}
                      AND CAST(student.semester AS UNSIGNED) =
                          CAST(s.semester AS UNSIGNED)
               )`,
            [assignmentId, req.user.student_id]
        );
        if (!assignments.length) {
            return res.status(404).json({ message: 'Assignment PDF not found' });
        }
        return sendDocumentPdf(
            res,
            assignments[0].attachment_file,
            `assignment-${assignmentId}.pdf`
        );
    } catch (error) {
        console.error('Student assignment PDF error:', error);
        res.status(500).json({ message: 'Unable to load assignment PDF' });
    }
});

module.exports = router;
