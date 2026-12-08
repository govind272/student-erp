const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");

router.use(auth, requireRole("admin"));

// ===============================
// GET DASHBOARD STATISTICS
// ===============================

router.get("/stats", (req, res) => {

    const sql = `
        SELECT

        (SELECT COUNT(*) FROM students) AS totalStudents,

        (SELECT COUNT(*) FROM faculty) AS totalFaculty,

        (SELECT COUNT(*) FROM subjects) AS totalSubjects,

        (
            SELECT COUNT(*)
            FROM users
            WHERE status = 'pending'
            AND role = 'student'
        ) AS pendingStudents
    `;


    db.query(sql, (err, result) => {

        if (err) {

            console.log(err);

            return res.status(500).json({
                message: "Failed to load dashboard statistics"
            });

        }


        res.json(result[0]);

    });

});


module.exports = router;