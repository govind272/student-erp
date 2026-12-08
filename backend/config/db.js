// MySQL Connection
const mysql = require("mysql2");
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "9935Gkgk@", // Yahan apna MySQL password likhna
    database: "student_erp"
}).promise();

// Database Connect
db.connect((err) => {
    if (err) {
        console.log("Database connection failed:", err);
    } else {
        console.log("MySQL Connected Successfully!");
    }
});
module.exports = db;