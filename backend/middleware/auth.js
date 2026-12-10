const jwt = require('jsonwebtoken');
const db = require('../config/db');
require('dotenv').config();

module.exports = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'No token' });
    }

    try {
        const token = authHeader.split(' ')[1];
        req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
        return res.status(401).json({ message: 'Invalid token' });
    }

    const userId = Number(req.user.user_id);
    if (!Number.isSafeInteger(userId) || userId < 1) {
        return res.status(401).json({ message: 'Invalid token' });
    }

    db.query(
        'SELECT role FROM users WHERE user_id = ? LIMIT 1',
        [userId],
        (error, accounts) => {
            if (error) {
                console.error('Authentication account check error:', error);
                return res.status(503).json({ message: 'Unable to verify account' });
            }

            if (!accounts.length || accounts[0].role !== req.user.role) {
                return res.status(401).json({ message: 'Account is no longer available' });
            }

            next();
        }
    );
};