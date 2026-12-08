const express = require("express");
const cors = require("cors");
const db = require("./config/db");
const studentRoutes = require("./routes/studentRoutes");
const facultyRoutes = require("./routes/facultyRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const facultySubjectRoutes = require("./routes/facultySubjectRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const noticeRoutes = require("./routes/noticeRoutes");
const timetableRoutes = require("./routes/timetableRoutes");
const feeRoutes = require("./routes/feeRoutes");
const facultyDashboardRoutes = require("./routes/facultyDashboardRoutes");
const facultyAuthRoutes = require("./routes/facultyAuthRoutes");
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
//student Routes
app.use("/students", studentRoutes);
app.use("/faculty", facultyRoutes);
app.use("/subjects", subjectRoutes);
app.use("/faculty-subjects",facultySubjectRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/notices", noticeRoutes);
app.use("/timetable", timetableRoutes);
app.use("/fees",feeRoutes);
app.use("/faculty-dashboard", facultyDashboardRoutes);
app.use("/faculty-auth", facultyAuthRoutes);


// Test Route
app.get("/", (req, res) => {
    res.send("Student ERP Backend is Running!");
});

// Students API
/*app.get("/students", (req, res) => {

    const sql = "SELECT * FROM students";

    db.query(sql, (err, result) => {
        if (err) {
            res.status(500).json(err);
        } else {
            res.json(result);
        }
    });

// }*/
// Student Registration API
app.post("/register", (req, res) => {

    
    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester,
        username,
        password
    } = req.body;

    // Check required fields
    if (
        !name ||
        !enrollment_no ||
        !email ||
        !phone ||
        !branch ||
        !semester ||
        !username ||
        !password
    ) {
        return res.status(400).json({
            message: "All fields are required"
        });
    }

    // Check if username already exists
    const checkUser = `
        SELECT * FROM users
        WHERE username = ? OR username = ?
    `;

    db.query(
        checkUser,
        [username, email],
        (err, result) => {

            if (err) {
                return res.status(500).json(err);
            }

            if (result.length > 0) {
                return res.status(400).json({
                    message: "Username already exists"
                });
            }

            // Insert into users table
            const userSql = `
                INSERT INTO users
                (username, password, role, status)
                VALUES (?, ?, 'student', 'pending')
            `;

            db.query(
                userSql,
                [username, password],
                (err, userResult) => {

                    if (err) {
                        return res.status(500).json(err);
                    }

                    const userId = userResult.insertId;

                    // Insert into students table
                    const studentSql = `
                        INSERT INTO students
                        (user_id, enrollment_no, name, email, phone, branch, semester)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                    `;

                    db.query(
                        studentSql,
                        [
                            userId,
                            enrollment_no,
                            name,
                            email,
                            phone,
                            branch,
                            semester
                        ],
                        (err) => {

                            if (err) {
                                return res.status(500).json(err);
                            }

                            res.status(201).json({
                                message: "Registration successful! Waiting for admin approval."
                            });

                        }
                    );

                }
            );

        }
    );

});
// Get Pending Students
app.get("/pending-students", (req, res) => {

    const sql = `
        SELECT 
            s.student_id,
            s.name,
            s.enrollment_no,
            s.email,
            s.phone,
            s.branch,
            s.semester,
            u.user_id,
            u.username,
            u.status
        FROM students s
        JOIN users u ON s.user_id = u.user_id
        WHERE u.status = 'pending'
    `;

    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json(result);

    });

});
// Approve Student
app.put("/approve-student/:userId", (req, res) => {

    const userId = req.params.userId;

    const sql = `
        UPDATE users
        SET status = 'approved'
        WHERE user_id = ?
    `;

    db.query(sql, [userId], (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json({
            message: "Student approved successfully!"
        });

    });

});
// Reject Student
// UPDATE STUDENT
/*app.put("/students/:id", (req, res) => {

    const id = req.params.id;

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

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
            branch,
            semester,
            id
        ],
        (err, result) => {

            if (err) {
                return res.status(500).json(err);
            }

            res.json({
                message: "Student updated successfully!"
            });

        }
    );

})*/
// Approved Students API
/*app.get("/approved-students", (req, res) => {

    const sql = `
        SELECT 
            s.student_id,
            s.name,
            s.enrollment_no,
            s.email,
            s.phone,
            s.branch,
            s.semester,
            u.username
        FROM students s
        JOIN users u ON s.user_id = u.user_id
        WHERE u.status = 'approved'
    `;

    db.query(sql, (err, result) => {
        if (err) {
            console.log(err);
            res.status(500).json(err);
        } else {
            res.json(result);
        }
    });

});
// DELETE STUDENT
app.delete("/students/:id", (req, res) => {

    const id = req.params.id;

    const sql = "DELETE FROM students WHERE student_id = ?";

    db.query(sql, [id], (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        res.json({
            message: "Student deleted successfully"
        });

    });

});


// UPDATE STUDENT
app.put("/students/:id", (req, res) => {

    const id = req.params.id;

    const {
        name,
        enrollment,
        email,
        phone,
        branch,
        semester
    } = req.body;

    const sql = `
        UPDATE students
        SET
            name = ?,
            enrollment = ?,
            email = ?,
            phone = ?,
            branch = ?,
            semester = ?
        WHERE student_id = ?
    `;

    db.query(
        sql,
        [name, enrollment, email, phone, branch, semester, id],
        (err, result) => {

            if (err) {
                return res.status(500).json(err);
            }

            res.json({
                message: "Student updated successfully"
            });

        }
    );

});
// ADD STUDENT
app.post("/students", (req, res) => {

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

    // Default password
    const password = "123456";

    // Pehle users table me user create karo
    const userSql = `
        INSERT INTO users (username, password, role, status)
        VALUES (?, ?, 'student', 'approved')
    `;

    db.query(
        userSql,
        [enrollment_no, password],
        (err, userResult) => {

            if (err) {
                console.log("User Error:", err);
                return res.status(500).json(err);
            }

            // Newly created user ka ID
            const user_id = userResult.insertId;

            // Ab students table me data insert karo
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
                    branch,
                    semester
                ],
                (err, result) => {

                    if (err) {
                        console.log("Student Error:", err);
                        return res.status(500).json(err);
                    }

                    res.json({
                        message: "Student added successfully!"
                    });

                }
            );

        }
    );

});*/
// GET ALL FACULTY
/*app.get("/faculty", (req, res) => {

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

});*/

// Start Server
app.listen(5000, () => {
    console.log("Server running on port 5000");
});