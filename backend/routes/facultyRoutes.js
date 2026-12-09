const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    generateTemporaryPassword,
    hashPassword
} = require("../utils/passwords");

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

router.delete("/:id", (req, res) => {

    const id = req.params.id;

    const sql = `
        DELETE FROM faculty
        WHERE faculty_id = ?
    `;

    db.query(sql, [id], (err) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json({
            message: "Faculty deleted successfully!"
        });

    });

});


module.exports = router;