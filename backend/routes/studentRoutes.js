const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    generateTemporaryPassword,
    hashPassword
} = require("../utils/passwords");
const path = require("path");
const {
    uploadDirectory,
    removeAchievementPdf
} = require("../middleware/achievementUpload");
const promiseDb = db.promise();

router.use(auth, requireRole("admin"));

// GET ALL STUDENTS
router.get("/", (req, res) => {

    const sql = "SELECT * FROM students";

    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// GET APPROVED STUDENTS
router.get("/approved", (req, res) => {

    const sql = `
        SELECT 
            s.student_id,
            s.name,
            s.enrollment_no,
            s.email,
            s.phone,
            s.branch,
            s.semester,
            u.username
        FROM students s
        JOIN users u ON s.user_id = u.user_id
        WHERE u.status = 'approved'
    `;

    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// ADD STUDENT
router.post("/", async (req, res) => {

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

    const temporaryPassword = generateTemporaryPassword();
    let passwordHash;
    try {
        passwordHash = await hashPassword(temporaryPassword);
    } catch (error) {
        console.error("Student password hashing error:", error);
        return res.status(500).json({ message: "Unable to create student account" });
    }

    const userSql = `
        INSERT INTO users (username, password, role, status)
        VALUES (?, ?, 'student', 'approved')
    `;

    db.query(userSql, [enrollment_no, passwordHash], (err, userResult) => {

        if (err) {
            console.log("User Error:", err);
            return res.status(500).json(err);
        }

        const user_id = userResult.insertId;

        const studentSql = `
            INSERT INTO students
            (user_id, name, enrollment_no, email, phone, branch, semester)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
            studentSql,
            [
                user_id,
                name,
                enrollment_no,
                email,
                phone,
                branch,
                semester
            ],
            (err) => {

                if (err) {
                    console.log("Student Error:", err);
                    return res.status(500).json(err);
                }

                res.json({
                    message: "Student added successfully!",
                    username: enrollment_no,
                    temporaryPassword
                });

            }
        );

    });

});


// UPDATE STUDENT
router.put("/:id", (req, res) => {

    const id = req.params.id;

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

    const sql = `
        UPDATE students
        SET
            name = ?,
            enrollment_no = ?,
            email = ?,
            phone = ?,
            branch = ?,
            semester = ?
        WHERE student_id = ?
    `;

    db.query(
        sql,
        [
            name,
            enrollment_no,
            email,
            phone,
            branch,
            semester,
            id
        ],
        (err) => {

            if (err) {
                return res.status(500).json(err);
            }

            res.json({
                message: "Student updated successfully!"
            });

        }
    );

});


// DELETE STUDENT
router.delete("/:id", async (req, res) => {
    try {
        const [files] = await promiseDb.query(
            'SELECT certificate_file FROM student_achievements WHERE student_id = ?',
            [req.params.id]
        );
        const [result] = await promiseDb.query(
            'DELETE FROM students WHERE student_id = ?',
            [req.params.id]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ message: 'Student not found' });
        }

        await Promise.all(files
            .filter((record) => /^[a-f0-9]{32}\.pdf$/i.test(record.certificate_file || ''))
            .map((record) => removeAchievementPdf({
                path: path.join(uploadDirectory, record.certificate_file)
            })));

        res.json({ message: "Student deleted successfully!" });
    } catch (error) {
        console.error('Student delete error:', error);
        res.status(500).json({ message: 'Unable to delete student' });
    }
});


module.exports = router;
