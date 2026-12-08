const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const promiseDb = db.promise();
const { hashPassword, verifyPassword } = require('../utils/passwords');
require('dotenv').config();

// POST /api/faculty-auth/login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body || {};

        if (typeof username !== 'string' || !username.trim() ||
            typeof password !== 'string' || !password) {
            return res.status(400).json({ message: 'Username & password required' });
        }

        // 1. User check
        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        const [users] = await promiseDb.query(
            `SELECT user_id, username, password, role, status
             FROM users
             WHERE username = ? AND role = 'faculty'`,
            [username.trim()]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const user = users[0];

        const passwordResult = await verifyPassword(password, user.password);
        if (!passwordResult.valid) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        if (user.status !== 'approved') {
            return res.status(403).json({ message: 'This faculty account is not active' });
        }

        const [facultyRows] = await promiseDb.query(
            'SELECT faculty_id, faculty_name, department FROM faculty WHERE user_id = ?',
            [user.user_id]
        );

        if (facultyRows.length === 0) {
            return res.status(404).json({ message: 'Faculty record not found' });
        }

        const faculty = facultyRows[0];

        if (passwordResult.needsUpgrade) {
            const passwordHash = await hashPassword(password);
            await promiseDb.query(
                'UPDATE users SET password = ? WHERE user_id = ?',
                [passwordHash, user.user_id]
            );
        }

        const token = jwt.sign(
            {
                user_id: user.user_id,
                faculty_id: faculty.faculty_id,
                name: faculty.faculty_name,
                role: 'faculty'
            },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Login successful',
            token,
            faculty: {
                faculty_id: faculty.faculty_id,
                name: faculty.faculty_name,
                department: faculty.department
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;