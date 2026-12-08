const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const db = require('../config/db');
require('dotenv').config();

// POST /api/faculty-auth/login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ message: 'Username & password required' });
        }

        // 1. User check
        const [users] = await db.query(
            'SELECT user_id, username, password, role FROM users WHERE username = ? AND role = "faculty"',
            [username]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const user = users[0];

        // 2. Password check (plain text — DB ke hisaab se)
        if (user.password !== password) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        // 3. Faculty record fetch
        const [facultyRows] = await db.query(
            'SELECT faculty_id, faculty_name, department FROM faculty WHERE user_id = ?',
            [user.user_id]
        );

        if (facultyRows.length === 0) {
            return res.status(404).json({ message: 'Faculty record not found' });
        }

        const faculty = facultyRows[0];

        // 4. JWT token
        const token = jwt.sign(
            {
                user_id: user.user_id,
                faculty_id: faculty.faculty_id,
                name: faculty.faculty_name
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