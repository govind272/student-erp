const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");

router.use(auth, requireRole("admin"));

// ===============================
// GET ALL NOTICES
// ===============================

router.get("/", (req, res) => {

    const sql = `
        SELECT *
        FROM notices
        ORDER BY posted_date DESC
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
// ADD NEW NOTICE
// ===============================

router.post("/", (req, res) => {

    const { title, message, posted_by, user_id } = req.body;

    const sql = `
        INSERT INTO notices
        (title, message, posted_by, user_id)
        VALUES (?, ?, ?, ?)
    `;

    db.query(
        sql,
        [title, message, posted_by || "Admin", user_id || null],
        (err, result) => {

            if (err) {
                console.log(err);

                return res.status(500).json({
                    message: "Notice add nahi hua!"
                });
            }

            res.json({
                message: "Notice added successfully!"
            });

        }
    );

});


// ===============================
// DELETE NOTICE
// ===============================

router.delete("/:id", (req, res) => {

    const noticeId = req.params.id;

    const sql = `
        DELETE FROM notices
        WHERE notice_id = ?
    `;

    db.query(sql, [noticeId], (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json({
            message: "Notice deleted successfully!"
        });

    });

});


module.exports = router;