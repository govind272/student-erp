const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { uploadDirectory } = require('../middleware/achievementUpload');
const { canonicalBranchSql } = require('../utils/academic');

const router = express.Router();
const promiseDb = db.promise();

router.use(auth);

function isPositiveInteger(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

router.get('/', requireRole('admin', 'faculty'), async (req, res) => {
    try {
        const [achievements] = await promiseDb.query(
            `SELECT a.achievement_id, a.title, a.category, a.achievement_date,
                    a.description, a.certificate_link,
                    a.certificate_file IS NOT NULL AS has_certificate,
                    a.created_at, s.student_id, s.name AS student_name,
                    s.enrollment_no, ${canonicalBranchSql('s.branch')} AS branch,
                    s.semester
             FROM student_achievements a
             JOIN students s ON s.student_id = a.student_id
             ORDER BY a.achievement_date DESC, a.achievement_id DESC`
        );
        res.json(achievements);
    } catch (error) {
        console.error('Achievement list error:', error);
        res.status(500).json({ message: 'Unable to load student achievements' });
    }
});

router.get(
    '/:achievementId/certificate',
    requireRole('admin', 'faculty', 'student'),
    async (req, res) => {
        const { achievementId } = req.params;
        if (!isPositiveInteger(achievementId)) {
            return res.status(400).json({ message: 'A valid achievement ID is required' });
        }

        try {
            const [rows] = await promiseDb.query(
                `SELECT student_id, certificate_file
                 FROM student_achievements
                 WHERE achievement_id = ?
                 LIMIT 1`,
                [Number(achievementId)]
            );
            if (rows.length === 0 || !rows[0].certificate_file) {
                return res.status(404).json({ message: 'Certificate not found' });
            }

            const achievement = rows[0];
            if (
                req.user.role === 'student' &&
                Number(req.user.student_id) !== Number(achievement.student_id)
            ) {
                return res.status(404).json({ message: 'Certificate not found' });
            }

            if (!/^[a-f0-9]{32}\.pdf$/i.test(achievement.certificate_file)) {
                console.error('Invalid stored achievement certificate filename');
                return res.status(500).json({ message: 'Certificate file is unavailable' });
            }

            const filePath = path.join(uploadDirectory, achievement.certificate_file);
            try {
                await fs.promises.access(filePath, fs.constants.R_OK);
            } catch (error) {
                return res.status(404).json({ message: 'Certificate file is unavailable' });
            }

            res.download(filePath, 'certificate.pdf', (error) => {
                if (error) {
                    console.error('Certificate download error:', error);
                    if (!res.headersSent) {
                        res.status(500).json({ message: 'Unable to download certificate' });
                    }
                }
            });
        } catch (error) {
            console.error('Certificate lookup error:', error);
            res.status(500).json({ message: 'Unable to download certificate' });
        }
    }
);

module.exports = router;
