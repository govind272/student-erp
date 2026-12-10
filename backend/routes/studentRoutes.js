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
const { removeDocumentPdf } = require("../middleware/documentUpload");
const {
    canonicalBranchSql,
    isValidBranch,
    normalizeBranch,
    normalizeSemester
} = require("../utils/academic");
const promiseDb = db.promise();

router.use(auth, requireRole("admin"));

// GET ALL STUDENTS
router.get("/", (req, res) => {

    const sql = `
        SELECT student_id, user_id, enrollment_no, name, email, phone,
               ${canonicalBranchSql("branch")} AS branch, semester, year
        FROM students
    `;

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
            ${canonicalBranchSql("s.branch")} AS branch,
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
    } = req.body || {};
    const normalizedSemester = normalizeSemester(semester);

    if (!isValidBranch(branch) || normalizedSemester === null) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE) and semester (1-8)"
        });
    }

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
                normalizeBranch(branch),
                normalizedSemester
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
    } = req.body || {};
    const normalizedSemester = normalizeSemester(semester);

    if (!isValidBranch(branch) || normalizedSemester === null) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE) and semester (1-8)"
        });
    }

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
            normalizeBranch(branch),
            normalizedSemester,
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
    const studentId = Number(req.params.id);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
        return res.status(400).json({ message: "A valid student ID is required" });
    }

    let connection;
    let files = [];
    let documentFiles = [];
    try {
        connection = await promiseDb.getConnection();
        await connection.beginTransaction();

        const [students] = await connection.query(
            'SELECT user_id FROM students WHERE student_id = ? FOR UPDATE',
            [studentId]
        );
        if (!students.length) {
            await connection.rollback();
            return res.status(404).json({ message: 'Student not found' });
        }

        const userId = students[0].user_id;
        let hasStudentAccount = false;
        if (userId) {
            const [accounts] = await connection.query(
                'SELECT role FROM users WHERE user_id = ? FOR UPDATE',
                [userId]
            );
            if (accounts.length && accounts[0].role !== 'student') {
                await connection.rollback();
                return res.status(409).json({
                    message: 'Student account role does not match; nothing was deleted'
                });
            }
            hasStudentAccount = accounts.length > 0;
        }

        [files] = await connection.query(
            'SELECT certificate_file FROM student_achievements WHERE student_id = ?',
            [studentId]
        );
        if (userId) {
            const [notices] = await connection.query(
                'SELECT attachment_file FROM notices WHERE user_id = ?',
                [userId]
            );
            documentFiles = notices
                .map((record) => record.attachment_file)
                .filter((filename) => typeof filename === 'string' && filename);
        }

        for (const table of [
            'student_achievements',
            'attendance_session_records',
            'attendance',
            'marks',
            'fees'
        ]) {
            await connection.query(
                `DELETE FROM ${table} WHERE student_id = ?`,
                [studentId]
            );
        }

        if (userId) {
            await connection.query(
                'DELETE FROM notices WHERE user_id = ?',
                [userId]
            );
        }

        const [studentResult] = await connection.query(
            'DELETE FROM students WHERE student_id = ?',
            [studentId]
        );
        if (!studentResult.affectedRows) {
            throw new Error('Student profile disappeared during deletion');
        }

        if (userId && hasStudentAccount) {
            const [accountResult] = await connection.query(
                "DELETE FROM users WHERE user_id = ? AND role = 'student'",
                [userId]
            );
            if (!accountResult.affectedRows) {
                throw new Error('Student account disappeared during deletion');
            }
        }

        await connection.commit();
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Student delete rollback error:', rollbackError);
            }
        }
        console.error('Student delete error:', error);
        return res.status(500).json({ message: 'Unable to delete student and linked information' });
    } finally {
        if (connection) connection.release();
    }

    const fileCleanupResults = await Promise.all(files
            .filter((record) => /^[a-f0-9]{32}\.pdf$/i.test(record.certificate_file || ''))
            .map((record) => removeAchievementPdf({
                path: path.join(uploadDirectory, record.certificate_file)
            })));
    const documentCleanupResults = await Promise.all(documentFiles.map(removeDocumentPdf));
    if (fileCleanupResults.includes(false) || documentCleanupResults.includes(false)) {
        return res.status(500).json({
            message: 'Student and account were deleted, but some uploaded files could not be removed'
        });
    }

    res.json({ message: "Student account and all linked information deleted successfully" });
});


module.exports = router;
