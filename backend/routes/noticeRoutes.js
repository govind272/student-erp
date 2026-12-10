const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { removeDocumentPdf } = require("../middleware/documentUpload");
const promiseDb = db.promise();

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

router.delete("/:id", async (req, res) => {
    const noticeId = Number(req.params.id);
    if (!Number.isSafeInteger(noticeId) || noticeId < 1) {
        return res.status(400).json({ message: "A valid notice ID is required" });
    }

    try {
        const [notices] = await promiseDb.query(
            'SELECT attachment_file FROM notices WHERE notice_id = ?',
            [noticeId]
        );
        if (!notices.length) {
            return res.status(404).json({ message: "Notice not found" });
        }

        const [result] = await promiseDb.query(
            'DELETE FROM notices WHERE notice_id = ?',
            [noticeId]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ message: "Notice not found" });
        }
        if (
            notices[0].attachment_file &&
            !(await removeDocumentPdf(notices[0].attachment_file))
        ) {
            return res.status(500).json({
                message: "Notice was deleted, but its PDF could not be removed"
            });
        }

        res.json({ message: "Notice deleted successfully!" });
    } catch (error) {
        console.error("Notice delete error:", error);
        res.status(500).json({ message: "Unable to delete notice" });
    }
});


module.exports = router;