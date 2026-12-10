const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const createCorsOptions = require("./config/cors");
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
const facultyAcademicRoutes = require("./routes/facultyAcademicRoutes");
const authRoutes = require("./routes/authRoutes");
const studentPortalRoutes = require("./routes/studentPortalRoutes");
const achievementRoutes = require("./routes/achievementRoutes");
const auth = require("./middleware/auth");
const requireRole = require("./middleware/requireRole");
const {
    generateTemporaryPassword,
    hashPassword
} = require("./utils/passwords");
const {
    canonicalBranchSql,
    isValidBranch,
    normalizeBranch,
    normalizeSemester
} = require("./utils/academic");
const app = express();
const promiseDb = db.promise();

if (!process.env.JWT_SECRET) {
    throw new Error("Missing required configuration: JWT_SECRET");
}

// Middleware
app.use(cors(createCorsOptions()));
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
app.use("/faculty-academics", facultyAcademicRoutes);
app.use("/auth", authRoutes);
app.use("/student-portal", studentPortalRoutes);
app.use("/achievements", achievementRoutes);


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
app.post("/register", async (req, res) => {
    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester,
        username,
        password
    } = req.body || {};
    const normalizedSemester = normalizeSemester(semester);

    if (
        typeof name !== "string" || !name.trim() ||
        typeof enrollment_no !== "string" || !enrollment_no.trim() ||
        typeof email !== "string" || !email.trim() ||
        typeof phone !== "string" || !phone.trim() ||
        typeof username !== "string" || !username.trim() ||
        typeof password !== "string" || !password
    ) {
        return res.status(400).json({
            message: "All fields are required"
        });
    }
    if (!isValidBranch(branch) || normalizedSemester === null) {
        return res.status(400).json({
            message: "Choose a valid branch (IT, EE, or CE) and semester (1-8)"
        });
    }

    try {
        const [existingUsers] = await promiseDb.query(
            'SELECT user_id FROM users WHERE username = ? LIMIT 1',
            [username.trim()]
        );
        const [existingStudents] = await promiseDb.query(
            `SELECT student_id
             FROM students
             WHERE email = ? OR enrollment_no = ?
             LIMIT 1`,
            [email.trim(), enrollment_no.trim()]
        );
        if (existingUsers.length || existingStudents.length) {
            return res.status(409).json({
                message: "Username, email, or enrollment number already exists"
            });
        }

        const passwordHash = await hashPassword(password);
        const [userResult] = await promiseDb.query(
            `INSERT INTO users (username, password, role, status)
             VALUES (?, ?, 'student', 'pending')`,
            [username.trim(), passwordHash]
        );
        await promiseDb.query(
            `INSERT INTO students
                (user_id, enrollment_no, name, email, phone, branch, semester)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                userResult.insertId,
                enrollment_no.trim(),
                name.trim(),
                email.trim(),
                phone.trim(),
                normalizeBranch(branch),
                normalizedSemester
            ]
        );

        res.status(201).json({
            message: "Registration successful! Waiting for admin approval."
        });
    } catch (error) {
        console.error("Student registration error:", error);
        res.status(500).json({ message: "Unable to complete registration" });
    }
});
// Get Pending Students
app.get("/pending-students", auth, requireRole("admin"), (req, res) => {

    const sql = `
        SELECT 
            s.student_id,
            s.name,
            s.enrollment_no,
            s.email,
            s.phone,
            ${canonicalBranchSql("s.branch")} AS branch,
            s.year,
            s.semester,
            u.user_id,
            u.username,
            u.status,
            u.created_at AS registration_date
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
app.put("/approve-student/:userId", auth, requireRole("admin"), (req, res) => {

    const userId = req.params.userId;

    const sql = `
        UPDATE users
        SET status = 'approved'
        WHERE user_id = ? AND role = 'student' AND status = 'pending'
    `;

    db.query(sql, [userId], (err, result) => {

        if (err) {
            return res.status(500).json(err);
        }

        if (!result.affectedRows) {
            return res.status(404).json({ message: "Pending student not found" });
        }

        res.json({ message: "Student approved successfully!" });

    });

});
app.put("/reject-student/:userId", auth, requireRole("admin"), (req, res) => {
    db.query(
        `UPDATE users
         SET status = 'rejected'
         WHERE user_id = ? AND role = 'student' AND status = 'pending'`,
        [req.params.userId],
        (err, result) => {
            if (err) {
                return res.status(500).json({ message: "Unable to reject student" });
            }
            if (!result.affectedRows) {
                return res.status(404).json({ message: "Pending student not found" });
            }
            res.json({ message: "Student registration rejected" });
        }
    );
});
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
            ${canonicalBranchSql("s.branch")} AS branch,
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
app.post("/students", async (req, res) => {

    const {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    } = req.body;

    const temporaryPassword = generateTemporaryPassword();
    let passwordHash;
    try {
        passwordHash = await hashPassword(temporaryPassword);
    } catch (error) {
        console.error("Student password hashing error:", error);
        return res.status(500).json({ message: "Unable to create student account" });
    }

    // Pehle users table me user create karo
    const userSql = `
        INSERT INTO users (username, password, role, status)
        VALUES (?, ?, 'student', 'approved')
    `;

    db.query(
        userSql,
        [enrollment_no, passwordHash],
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
                        message: "Student added successfully!",
                        username: enrollment_no,
                        temporaryPassword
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

const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port number");
}

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});