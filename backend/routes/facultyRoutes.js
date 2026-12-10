const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    generateTemporaryPassword,
    hashPassword
} = require("../utils/passwords");
const { removeDocumentPdf } = require("../middleware/documentUpload");
const promiseDb = db.promise();

router.use(auth, requireRole("admin"));


// ==============================
// GET ALL FACULTY
// ==============================

router.get("/", (req, res) => {

    const sql = `
        SELECT 
            faculty_id,
            faculty_name,
            email,
            phone,
            department,
            designation
        FROM faculty
    `;

    db.query(sql, (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// ==============================
// ADD FACULTY
// ==============================

router.post("/", async (req, res) => {

    const {
        faculty_name,
        email,
        phone,
        department,
        designation
    } = req.body;

    const temporaryPassword = generateTemporaryPassword();
    let passwordHash;
    try {
        passwordHash = await hashPassword(temporaryPassword);
    } catch (error) {
        console.error("Faculty password hashing error:", error);
        return res.status(500).json({ message: "Unable to create faculty account" });
    }

    // Create user first
    const userSql = `
        INSERT INTO users (username, password, role, status)
        VALUES (?, ?, 'faculty', 'approved')
    `;

    db.query(
        userSql,
        [email, passwordHash],
        (err, userResult) => {

            if (err) {
                console.log("User Error:", err);
                return res.status(500).json(err);
            }

            const user_id = userResult.insertId;

            // Insert faculty details
            const facultySql = `
                INSERT INTO faculty
                (user_id, faculty_name, email, phone, department, designation)
                VALUES (?, ?, ?, ?, ?, ?)
            `;

            db.query(
                facultySql,
                [
                    user_id,
                    faculty_name,
                    email,
                    phone,
                    department,
                    designation
                ],
                (err) => {

                    if (err) {
                        console.log("Faculty Error:", err);
                        return res.status(500).json(err);
                    }

                    res.json({
                        message: "Faculty added successfully!",
                        username: email,
                        temporaryPassword
                    });

                }
            );

        }
    );

});


// ==============================
// UPDATE FACULTY
// ==============================

router.put("/:id", (req, res) => {

    const id = req.params.id;

    const {
        faculty_name,
        email,
        phone,
        department,
        designation
    } = req.body;

    const sql = `
        UPDATE faculty
        SET
            faculty_name = ?,
            email = ?,
            phone = ?,
            department = ?,
            designation = ?
        WHERE faculty_id = ?
    `;

    db.query(
        sql,
        [
            faculty_name,
            email,
            phone,
            department,
            designation,
            id
        ],
        (err) => {

            if (err) {
                console.log(err);
                return res.status(500).json(err);
            }

            res.json({
                message: "Faculty updated successfully!"
            });

        }
    );

});


// ==============================
// DELETE FACULTY
// ==============================

router.delete("/:id", async (req, res) => {
    const facultyId = Number(req.params.id);
    if (!Number.isSafeInteger(facultyId) || facultyId < 1) {
        return res.status(400).json({ message: "A valid faculty ID is required" });
    }

    let connection;
    let documentFiles = [];
    try {
        connection = await promiseDb.getConnection();
        await connection.beginTransaction();

        const [faculty] = await connection.query(
            'SELECT user_id FROM faculty WHERE faculty_id = ? FOR UPDATE',
            [facultyId]
        );
        if (!faculty.length) {
            await connection.rollback();
            return res.status(404).json({ message: "Faculty not found" });
        }

        const userId = faculty[0].user_id;
        let hasFacultyAccount = false;
        if (userId) {
            const [accounts] = await connection.query(
                'SELECT role FROM users WHERE user_id = ? FOR UPDATE',
                [userId]
            );
            if (accounts.length && accounts[0].role !== 'faculty') {
                await connection.rollback();
                return res.status(409).json({
                    message: 'Faculty account role does not match; nothing was deleted'
                });
            }
            hasFacultyAccount = accounts.length > 0;
        }

        const [assignments] = await connection.query(
            'SELECT attachment_file FROM assignments WHERE faculty_id = ?',
            [facultyId]
        );
        const notices = userId
            ? await connection.query(
                'SELECT attachment_file FROM notices WHERE user_id = ?',
                [userId]
            )
            : [[]];
        documentFiles = [
            ...assignments.map((record) => record.attachment_file),
            ...notices[0].map((record) => record.attachment_file)
        ].filter((filename) => typeof filename === 'string' && filename);

        for (const table of [
            'assignments',
            'attendance',
            'attendance_sessions',
            'marks',
            'faculty_subject'
        ]) {
            await connection.query(
                `DELETE FROM ${table} WHERE faculty_id = ?`,
                [facultyId]
            );
        }

        if (userId) {
            await connection.query(
                'DELETE FROM notices WHERE user_id = ?',
                [userId]
            );
        }

        const [facultyResult] = await connection.query(
            'DELETE FROM faculty WHERE faculty_id = ?',
            [facultyId]
        );
        if (!facultyResult.affectedRows) {
            throw new Error('Faculty profile disappeared during deletion');
        }

        if (userId && hasFacultyAccount) {
            const [accountResult] = await connection.query(
                "DELETE FROM users WHERE user_id = ? AND role = 'faculty'",
                [userId]
            );
            if (!accountResult.affectedRows) {
                throw new Error('Faculty account disappeared during deletion');
            }
        }

        await connection.commit();
        const cleanupResults = await Promise.all(documentFiles.map(removeDocumentPdf));
        if (cleanupResults.includes(false)) {
            return res.status(500).json({
                message: "Faculty account was deleted, but some linked PDFs could not be removed"
            });
        }
        res.json({ message: "Faculty account and all linked information deleted successfully" });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Faculty delete rollback error:', rollbackError);
            }
        }
        console.error('Faculty delete error:', error);
        res.status(500).json({ message: 'Unable to delete faculty and linked information' });
    } finally {
        if (connection) connection.release();
    }
});


module.exports = router;