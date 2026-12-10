const express = require('express');
const db = require('../config/db');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const {
    canonicalBranchSql
} = require('../utils/academic');
const {
    receiveAchievementPdf,
    isPdfFile,
    removeAchievementPdf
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
            `SELECT achievement_id, title, category, achievement_date,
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
    const { title, category, achievement_date, description, certificate_link } = req.body || {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanCategory = typeof category === 'string' ? category.trim() : '';
    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    const linkResult = normalizeCertificateLink(certificate_link);

    if (
        !cleanTitle ||
        cleanTitle.length > 200 ||
        !cleanCategory ||
        cleanCategory.length > 100 ||
        !isValidDate(achievement_date) ||
        !cleanDescription ||
        cleanDescription.length > 10000
    ) {
        return rejectAchievement(
            req,
            res,
            400,
            'Enter a title, category, valid achievement date, and description (up to 10,000 characters)'
        );
    }

    if (!linkResult.valid) {
        return rejectAchievement(req, res, 400, 'Enter a valid HTTP or HTTPS certificate link');
    }

    if (req.file) {
        try {
            if (!(await isPdfFile(req.file.path))) {
                return rejectAchievement(req, res, 400, 'The uploaded file is not a valid PDF');
            }
        } catch (error) {
            console.error('Achievement PDF validation error:', error);
            return rejectAchievement(req, res, 500, 'Unable to validate certificate PDF');
        }
    }

    try {
        const [result] = await promiseDb.query(
            `INSERT INTO student_achievements
                (student_id, title, category, achievement_date, description,
                 certificate_link, certificate_file)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.student_id,
                cleanTitle,
                cleanCategory,
                achievement_date,
                cleanDescription,
                linkResult.link,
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

router.get('/notices', async (req, res) => {
    try {
        const [notices] = await promiseDb.query(
            `SELECT notice_id, title, message, posted_by, posted_date
             FROM notices
             ORDER BY posted_date DESC, notice_id DESC`
        );
        res.json(notices);
    } catch (error) {
        console.error('Student notices error:', error);
        res.status(500).json({ message: 'Unable to load notices' });
    }
});

router.get('/attendance', async (req, res) => {
    try {
        const [attendance] = await promiseDb.query(
            `SELECT s.subject_code, s.subject_name, a.total_classes, a.attended_classes
             FROM attendance a
             JOIN subjects s ON s.subject_id = a.subject_id
             WHERE a.student_id = ?
             ORDER BY s.subject_name`,
            [req.user.student_id]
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

module.exports = router;
