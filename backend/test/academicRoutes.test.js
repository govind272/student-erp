const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousSecret = process.env.JWT_SECRET;
const queryCalls = [];
const returnedSubjects = [
    {
        subject_id: 4,
        subject_code: 'IT101',
        subject_name: 'Programming',
        branch: 'IT',
        semester: 1,
        credits: 4
    }
];
const fakeDatabase = {
    query(sql, params, callback) {
        queryCalls.push({ sql, params });
        if (/SELECT role FROM users/.test(sql)) {
            const roles = { 1: 'admin', 7: 'student' };
            const role = roles[params[0]];
            callback(null, role ? [{ role }] : []);
            return;
        }
        callback(null, { insertId: 99, affectedRows: 1 });
    },
    promise() {
        return {
            async query(sql, params) {
                queryCalls.push({ sql, params });
                return [returnedSubjects];
            }
        };
    }
};

const databaseModule = new Module(databasePath, module);
databaseModule.filename = databasePath;
databaseModule.loaded = true;
databaseModule.exports = fakeDatabase;
require.cache[databasePath] = databaseModule;
process.env.JWT_SECRET = 'academic-route-test-secret';

const studentPortalRoutes = require('../routes/studentPortalRoutes');
const studentRoutes = require('../routes/studentRoutes');
const subjectRoutes = require('../routes/subjectRoutes');

test.after(() => {
    delete require.cache[require.resolve('../routes/studentPortalRoutes')];
    delete require.cache[require.resolve('../routes/studentRoutes')];
    delete require.cache[require.resolve('../routes/subjectRoutes')];
    if (previousDatabaseModule) {
        require.cache[databasePath] = previousDatabaseModule;
    } else {
        delete require.cache[databasePath];
    }
    if (previousSecret === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = previousSecret;
    }
});

async function withServer(app, callback) {
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    try {
        await callback(`http://127.0.0.1:${server.address().port}`);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
}

function tokenFor(role, userId, studentId) {
    return jwt.sign(
        { role, user_id: userId, student_id: studentId },
        process.env.JWT_SECRET
    );
}

test('student subjects endpoint uses only authenticated identity and matches legacy branches', async () => {
    queryCalls.length = 0;
    const app = express();
    app.use('/student-portal', studentPortalRoutes);
    const token = tokenFor('student', 7, 42);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/student-portal/subjects?student_id=999`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), returnedSubjects);
    });

    const subjectQueries = queryCalls.filter(({ sql }) => !/SELECT role FROM users/.test(sql));
    assert.equal(subjectQueries.length, 1);
    assert.deepEqual(subjectQueries[0].params, [42, 7]);
    assert.match(subjectQueries[0].sql, /WHEN 'CSE' THEN 'IT'/);
    assert.match(subjectQueries[0].sql, /WHEN 'ECE' THEN 'CE'/);
    assert.match(subjectQueries[0].sql, /CAST\(sub\.semester AS UNSIGNED\)/);
});

test('admin subject and student endpoints reject invalid branch and semester values', async () => {
    queryCalls.length = 0;
    const app = express();
    app.use(express.json());
    app.use('/subjects', subjectRoutes);
    app.use('/students', studentRoutes);
    const token = tokenFor('admin', 1);
    const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
    };

    await withServer(app, async (baseUrl) => {
        const invalidSubjectBranch = await fetch(`${baseUrl}/subjects`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                subject_code: 'X1',
                subject_name: 'Example',
                branch: 'ME',
                semester: 1,
                credits: 3
            })
        });
        assert.equal(invalidSubjectBranch.status, 400);

        const invalidSubjectSemester = await fetch(`${baseUrl}/subjects`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                subject_code: 'X1',
                subject_name: 'Example',
                branch: 'IT',
                semester: 9,
                credits: 3
            })
        });
        assert.equal(invalidSubjectSemester.status, 400);

        const invalidStudentAcademicData = await fetch(`${baseUrl}/students`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                name: 'Example',
                enrollment_no: 'TEST1',
                email: 'test@example.invalid',
                phone: '123',
                branch: 'IT',
                semester: 0
            })
        });
        assert.equal(invalidStudentAcademicData.status, 400);
    });

    assert.equal(
        queryCalls.filter(({ sql }) => !/SELECT role FROM users/.test(sql)).length,
        0
    );
});
