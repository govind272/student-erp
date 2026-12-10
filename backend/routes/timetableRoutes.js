const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
    canonicalBranchSql,
    isValidBranch,
    normalizeBranch
} = require("../utils/academic");

router.use(auth, requireRole("admin"));

// ===============================
// GET ALL TIMETABLE
// ===============================

router.get("/", (req, res) => {

    const sql = `
        SELECT
            t.timetable_id,
            t.subject_id,
            ${canonicalBranchSql("t.branch")} AS branch,
            t.year,
            s.subject_code,
            s.subject_name,
            t.day_of_week,
            t.start_time,
            t.end_time,
            t.room_no
        FROM timetable t
        JOIN subjects s
        ON t.subject_id = s.subject_id
        ORDER BY
            t.branch,
            t.year,
            FIELD(
                t.day_of_week,
                'Monday',
                'Tuesday',
                'Wednesday',
                'Thursday',
                'Friday',
                'Saturday'
            ),
            t.start_time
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
// ADD TIMETABLE
// ===============================

router.post("/", (req, res) => {

    const {
        subject_id,
        branch,
        year,
        day_of_week,
        start_time,
        end_time,
        room_no
    } = req.body || {};

    if (!isValidBranch(branch)) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE)"
        });
    }


    const sql = `
        INSERT INTO timetable
        (
            subject_id,
            branch,
            year,
            day_of_week,
            start_time,
            end_time,
            room_no
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;


    db.query(
        sql,
        [
            subject_id,
            normalizeBranch(branch),
            year,
            day_of_week,
            start_time,
            end_time,
            room_no
        ],
        (err) => {

            if (err) {

                console.log(err);

                return res.status(500).json({
                    message: "Timetable add nahi hua!"
                });

            }

            res.json({
                message: "Timetable added successfully!"
            });

        }
    );

});


// ===============================
// DELETE TIMETABLE
// ===============================

router.delete("/:id", (req, res) => {

    const id = req.params.id;

    const sql = `
        DELETE FROM timetable
        WHERE timetable_id = ?
    `;

    db.query(sql, [id], (err) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json({
            message: "Timetable deleted successfully!"
        });

    });

});


module.exports = router;