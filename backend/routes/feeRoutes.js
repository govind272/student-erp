const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { canonicalBranchSql } = require("../utils/academic");

router.use(auth, requireRole("admin"));

// =================================
// GET ALL FEES WITH STUDENT DETAILS
// =================================

router.get("/", (req, res) => {

    const sql = `
        SELECT 
            fees.*,
            students.name,
            students.enrollment_no,
            ${canonicalBranchSql("students.branch")} AS branch,
            students.year
        FROM fees
        JOIN students 
            ON fees.student_id = students.student_id
        ORDER BY fees.fee_id DESC
    `;

    db.query(sql, (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).json(err);
        }

        res.json(result);

    });

});


// =================================
// ADD FEE
// =================================

router.post("/", (req, res) => {

    const { student_id, total_amount } = req.body;

    const paid_amount = 0;
    const due_amount = total_amount;
    const payment_status = "Pending";


    const sql = `
        INSERT INTO fees
        (student_id, total_amount, paid_amount, due_amount, payment_status)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [
            student_id,
            total_amount,
            paid_amount,
            due_amount,
            payment_status
        ],
        (err, result) => {

            if (err) {

                console.log(err);

                return res.status(500).json({
                    message: "Fee add nahi hui!"
                });

            }

            res.json({
                message: "Fee added successfully!"
            });

        }
    );

});


// =================================
// UPDATE PAYMENT
// =================================

router.put("/:id", (req, res) => {

    const feeId = req.params.id;
    const { paid_amount } = req.body;

    const paymentAmount = Number(paid_amount);


    // VALIDATE PAYMENT

    if (!paymentAmount || paymentAmount <= 0) {

        return res.status(400).json({
            message: "Please enter a valid payment amount!"
        });

    }


    // GET EXISTING FEE DATA

    const getFeeSql = `
        SELECT * FROM fees
        WHERE fee_id = ?
    `;


    db.query(getFeeSql, [feeId], (err, result) => {

        if (err) {

            console.log(err);

            return res.status(500).json({
                message: "Database error!"
            });

        }


        if (result.length === 0) {

            return res.status(404).json({
                message: "Fee record not found!"
            });

        }


        const fee = result[0];


        const currentPaid = Number(fee.paid_amount);
        const totalAmount = Number(fee.total_amount);
        const currentDue = Number(fee.due_amount);


        // CHECK IF ALREADY PAID

        if (fee.payment_status === "Paid") {

            return res.status(400).json({
                message: "Full fee is already paid!"
            });

        }


        // CHECK PAYMENT DOES NOT EXCEED DUE

        if (paymentAmount > currentDue) {

            return res.status(400).json({
                message: `Payment cannot be greater than due amount ₹${currentDue}`
            });

        }


        // CALCULATE NEW AMOUNTS

        const newPaidAmount =
            currentPaid + paymentAmount;


        const newDueAmount =
            totalAmount - newPaidAmount;


        // UPDATE STATUS

        let paymentStatus;

        if (newDueAmount === 0) {

            paymentStatus = "Paid";

        } else if (newPaidAmount > 0) {

            paymentStatus = "Partial";

        } else {

            paymentStatus = "Pending";

        }


        // UPDATE DATABASE

        const updateSql = `
            UPDATE fees
            SET
                paid_amount = ?,
                due_amount = ?,
                payment_status = ?,
                payment_date = CURDATE()
            WHERE fee_id = ?
        `;


        db.query(
            updateSql,
            [
                newPaidAmount,
                newDueAmount,
                paymentStatus,
                feeId
            ],

            (err) => {

                if (err) {

                    console.log(err);

                    return res.status(500).json({
                        message: "Payment update nahi hua!"
                    });

                }


                res.json({
                    message: "Payment updated successfully!"
                });

            }

        );

    });

});

module.exports = router;