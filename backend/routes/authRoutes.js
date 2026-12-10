const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { hashPassword, verifyPassword } = require('../utils/passwords');
const { canonicalBranchSql } = require('../utils/academic');
require('dotenv').config();

const router = express.Router();
const promiseDb = db.promise();

router.post('/login', async (req, res) => {
    const { username, password } = req.body || {};

    if (typeof username !== 'string' || !username.trim() ||
        typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        const [users] = await promiseDb.query(
            `SELECT user_id, username, password, role, status
             FROM users
             WHERE username = ?
             LIMIT 1`,
            [username.trim()]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        const user = users[0];
        const passwordResult = await verifyPassword(password, user.password);
        if (!passwordResult.valid) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        if (user.role === 'faculty') {
            return res.status(403).json({ message: 'Please use the faculty login page' });
        }
        if (user.role !== 'admin' && user.role !== 'student') {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        if (user.role === 'student' && user.status !== 'approved') {
            const message = user.status === 'rejected'
                ? 'Your registration was not approved. Contact the administrator.'
                : 'Your account is awaiting administrator approval.';
            return res.status(403).json({ message });
        }

        if (user.role === 'admin' && user.status &&
            user.status !== 'approved') {
            return res.status(403).json({ message: 'This administrator account is not active' });
        }

        let student = null;
        if (user.role === 'student') {
            const [students] = await promiseDb.query(
                `SELECT student_id, name, enrollment_no,
                        ${canonicalBranchSql('branch')} AS branch, semester
                 FROM students
                 WHERE user_id = ?
                 LIMIT 1`,
                [user.user_id]
            );
            if (students.length === 0) {
                return res.status(403).json({ message: 'Student profile is not available' });
            }
            student = students[0];
        }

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
                role: user.role,
                ...(student ? { student_id: student.student_id } : {})
            },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Login successful',
            token,
            role: user.role,
            name: student ? student.name : user.username,
            ...(student ? { student } : {})
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Unable to complete login' });
    }
});

module.exports = router;
