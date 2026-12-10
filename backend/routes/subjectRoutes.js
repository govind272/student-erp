const express = require("express");
const router = express.Router();
const db = require("../config/db");
const promiseDb = db.promise();
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    canonicalBranchSql,
    isValidBranch,
    normalizeBranch,
    normalizeSemester
} = require("../utils/academic");
const { removeDocumentPdf } = require("../middleware/documentUpload");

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
router.delete("/:id", async (req, res) => {
    const subjectId = Number(req.params.id);
    if (!Number.isSafeInteger(subjectId) || subjectId < 1) {
        return res.status(400).json({ message: "A valid subject ID is required" });
    }

    let connection;
    let documentFiles = [];
    try {
        connection = await promiseDb.getConnection();
        await connection.beginTransaction();

        const [subjects] = await connection.query(
            'SELECT subject_id FROM subjects WHERE subject_id = ? FOR UPDATE',
            [subjectId]
        );
        if (!subjects.length) {
            await connection.rollback();
            return res.status(404).json({ message: "Subject not found" });
        }

        const [assignments] = await connection.query(
            'SELECT attachment_file FROM assignments WHERE subject_id = ?',
            [subjectId]
        );
        const [notices] = await connection.query(
            'SELECT attachment_file FROM notices WHERE subject_id = ?',
            [subjectId]
        );
        documentFiles = [
            ...assignments.map((record) => record.attachment_file),
            ...notices.map((record) => record.attachment_file)
        ].filter((filename) => typeof filename === 'string' && filename);

        for (const table of [
            'assignments',
            'notices',
            'attendance',
            'attendance_sessions',
            'marks',
            'timetable',
            'faculty_subject'
        ]) {
            await connection.query(
                `DELETE FROM ${table} WHERE subject_id = ?`,
                [subjectId]
            );
        }

        const [result] = await connection.query(
            'DELETE FROM subjects WHERE subject_id = ?',
            [subjectId]
        );
        if (!result.affectedRows) {
            throw new Error('Subject disappeared during deletion');
        }

        await connection.commit();
        const cleanupResults = await Promise.all(documentFiles.map(removeDocumentPdf));
        if (cleanupResults.includes(false)) {
            return res.status(500).json({
                message: "Subject was deleted, but some linked PDFs could not be removed"
            });
        }
        res.json({
            message: "Subject and all linked timetable, assignment, notice, faculty, attendance, and marks data deleted successfully"
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Subject delete rollback error:', rollbackError);
            }
        }
        console.error('Subject delete error:', error);
        const message = error.code === 'ER_ROW_IS_REFERENCED_2'
            ? 'Subject has additional linked records that could not be deleted'
            : 'Unable to delete subject and linked records';
        res.status(500).json({ message });
    } finally {
        if (connection) connection.release();
    }
});


module.exports = router;