const express = require("express");
const router = express.Router();
const db = require("../config/db");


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
router.post("/", (req, res) => {

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

    const password = "123456";

    const userSql = `
        INSERT INTO users (username, password, role, status)
        VALUES (?, ?, 'student', 'approved')
    `;

    db.query(userSql, [enrollment_no, password], (err, userResult) => {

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
                    message: "Student added successfully!"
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
router.delete("/:id", (req, res) => {

    const id = req.params.id;

    const sql = "DELETE FROM students WHERE student_id = ?";

    db.query(sql, [id], (err) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json({
            message: "Student deleted successfully!"
        });

    });

});


module.exports = router;
