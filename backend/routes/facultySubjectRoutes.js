const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");

router.use(auth, requireRole("admin"));

// ===============================
// GET ALL FACULTY-SUBJECT ASSIGNMENTS
// ===============================

router.get("/", (req, res) => {

    const sql = `
        SELECT 
            fs.faculty_id,
            fs.subject_id,
            f.faculty_name,
            s.subject_code,
            s.subject_name
        FROM faculty_subject fs
        JOIN faculty f ON fs.faculty_id = f.faculty_id
        JOIN subjects s ON fs.subject_id = s.subject_id
    `;

    db.query(sql, (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// ===============================
// ASSIGN SUBJECT TO FACULTY
// ===============================

router.post("/", (req, res) => {

    const {
        faculty_id,
        subject_id
    } = req.body;


    const sql = `
        INSERT INTO faculty_subject
        (faculty_id, subject_id)
        VALUES (?, ?)
    `;

    db.query(
        sql,
        [faculty_id, subject_id],
        (err) => {

            if (err) {

                console.log(err);

                return res.status(500).json({
                    message: "This subject may already be assigned to this faculty!"
                });

            }

            res.json({
                message: "Subject assigned successfully!"
            });

        }
    );

});


// ===============================
// REMOVE ASSIGNMENT
// ===============================

router.delete("/:facultyId/:subjectId", (req, res) => {

    const facultyId = req.params.facultyId;
    const subjectId = req.params.subjectId;


    const sql = `
        DELETE FROM faculty_subject
        WHERE faculty_id = ?
        AND subject_id = ?
    `;

    db.query(
        sql,
        [facultyId, subjectId],
        (err) => {

            if (err) {

                console.log(err);
                return res.status(500).json(err);

            }

            res.json({
                message: "Assignment removed successfully!"
            });

        }
    );

});


module.exports = router;