const path = require("path");
const mysql = require("mysql2");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const requiredSettings = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"];
const missingSettings = requiredSettings.filter(
    (setting) => process.env[setting] === undefined
);
if (missingSettings.length > 0) {
    throw new Error(
        `Missing database configuration: ${missingSettings.join(", ")}`
    );
}

const databasePort = process.env.DB_PORT === undefined
    ? 3306
    : Number(process.env.DB_PORT);
if (!Number.isInteger(databasePort) || databasePort < 1 || databasePort > 65535) {
    throw new Error("DB_PORT must be a valid TCP port number");
}

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: databasePort,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

db.getConnection((err, connection) => {
    if (err) {
        console.error("Database connection failed:", err);
    } else {
        console.log("MySQL Connected Successfully!");
        connection.release();
    }
});

module.exports = db;