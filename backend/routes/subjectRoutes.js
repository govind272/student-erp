const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");

router.use(auth, requireRole("admin"));

// ===============================
// GET ALL SUBJECTS
// ===============================
router.get("/", (req, res) => {

    const sql = "SELECT * FROM subjects";

    db.query(sql, (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// ===============================
// ADD SUBJECT
// ===============================
router.post("/", (req, res) => {

    const {
        subject_code,
        subject_name,
        branch,
        semester,
        credits
    } = req.body;

    const sql = `
        INSERT INTO subjects
        (subject_code, subject_name, branch, semester, credits)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [
            subject_code,
            subject_name,
            branch,
            semester,
            credits
        ],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).json(err);
            }

            res.json({
                message: "Subject added successfully!"
            });

        }
    );

});


// ===============================
// UPDATE SUBJECT
// ===============================
router.put("/:id", (req, res) => {

    const id = req.params.id;

    const {
        subject_code,
        subject_name,
        branch,
        semester,
        credits
    } = req.body;

    const sql = `
        UPDATE subjects
        SET
            subject_code = ?,
            subject_name = ?,
            branch = ?,
            semester = ?,
            credits = ?
        WHERE subject_id = ?
    `;

    db.query(
        sql,
        [
            subject_code,
            subject_name,
            branch,
            semester,
            credits,
            id
        ],
        (err) => {

            if (err) {
                console.log(err);
                return res.status(500).json(err);
            }

            res.json({
                message: "Subject updated successfully!"
            });

        }
    );

});


// ===============================
// DELETE SUBJECT
// ===============================
router.delete("/:id", (req, res) => {

    const id = req.params.id;

    const sql = `
        DELETE FROM subjects
        WHERE subject_id = ?
    `;

    db.query(sql, [id], (err) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json({
            message: "Subject deleted successfully!"
        });

    });

});


module.exports = router;