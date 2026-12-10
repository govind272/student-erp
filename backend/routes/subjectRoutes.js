const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    canonicalBranchSql,
    isValidBranch,
    normalizeBranch,
    normalizeSemester
} = require("../utils/academic");

router.use(auth, requireRole("admin"));

// ===============================
// GET ALL SUBJECTS
// ===============================
router.get("/", (req, res) => {

    const sql = `
        SELECT subject_id, subject_code, subject_name,
               ${canonicalBranchSql("branch")} AS branch,
               semester, credits
        FROM subjects
        ORDER BY branch, semester, subject_code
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
// ADD SUBJECT
// ===============================
router.post("/", (req, res) => {

    const {
        subject_code,
        subject_name,
        branch,
        semester,
        credits
    } = req.body || {};
    const normalizedSemester = normalizeSemester(semester);

    if (!isValidBranch(branch) || normalizedSemester === null) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE) and semester (1-8)"
        });
    }

    if (
        typeof subject_code !== "string" || !subject_code.trim() ||
        typeof subject_name !== "string" || !subject_name.trim() ||
        !Number.isFinite(Number(credits)) || Number(credits) <= 0
    ) {
        return res.status(400).json({
            message: "Enter a subject code, subject name, and valid credits"
        });
    }

    const sql = `
        INSERT INTO subjects
        (subject_code, subject_name, branch, semester, credits)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [
            subject_code.trim(),
            subject_name.trim(),
            normalizeBranch(branch),
            normalizedSemester,
            Number(credits)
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
    } = req.body || {};
    const normalizedSemester = normalizeSemester(semester);

    if (!isValidBranch(branch) || normalizedSemester === null) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE) and semester (1-8)"
        });
    }

    if (
        typeof subject_code !== "string" || !subject_code.trim() ||
        typeof subject_name !== "string" || !subject_name.trim() ||
        !Number.isFinite(Number(credits)) || Number(credits) <= 0
    ) {
        return res.status(400).json({
            message: "Enter a subject code, subject name, and valid credits"
        });
    }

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
            subject_code.trim(),
            subject_name.trim(),
            normalizeBranch(branch),
            normalizedSemester,
            Number(credits),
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