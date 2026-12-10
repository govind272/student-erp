const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');
const returnedAttendanceSummary = [{
    subject_code: 'IT101',
    subject_name: 'Programming',
    total_classes: 6,
    attended_classes: 4
}];

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousAuthModule = require.cache[require.resolve('../middleware/auth')];
const previousRouteModule = require.cache[require.resolve('../routes/facultyAcademicRoutes')];
const previousSecret = process.env.JWT_SECRET;
const databaseEvents = [];
const sessionEvents = [];
const roster = [
    { student_id: 41 },
    { student_id: 42 }
];
const attendanceRoster = [
    {
        student_id: 41,
        name: 'Student One',
        enrollment_no: 'ENR41',
        attendance_status: 'present',
        total_classes: 12,
        attended_classes: 8
    },
    {
        student_id: 42,
        name: 'Student Two',
        enrollment_no: 'ENR42',
        attendance_status: null,
        total_classes: 7,
        attended_classes: 3
    }
];

function makeConnection() {
    return {
        async beginTransaction() {
            sessionEvents.push({ type: 'begin' });
        },
        async query(sql, params = []) {
            sessionEvents.push({ type: 'query', sql, params });
            if (/SELECT attendance_session_id/.test(sql)) {
                return [[{ attendance_session_id: 79 }], []];
            }
            return [{ affectedRows: 1 }, []];
        },
        async commit() {
            sessionEvents.push({ type: 'commit' });
        },
        async rollback() {
            sessionEvents.push({ type: 'rollback' });
        },
        release() {
            sessionEvents.push({ type: 'release' });
        }
    };
}

const fakeDatabase = {
    query(sql, params, callback) {
        databaseEvents.push({ sql, params });
        if (/SELECT role FROM users/.test(sql)) {
            const roles = { 700: 'faculty', 701: 'student' };
            const role = roles[params[0]];
            callback(null, role ? [{ role }] : []);
            return;
        }
        callback(null, []);
    },
    promise() {
        return {
            async query(sql, params = []) {
                databaseEvents.push({ sql, params });
                if (/FROM subjects sub/.test(sql) && /attendance_session_records/.test(sql)) {
                    return [returnedAttendanceSummary, []];
                }
                if (/SELECT 1 FROM faculty_subject/.test(sql)) {
                    return [[{ assigned: 1 }], []];
                }
                if (/LEFT JOIN attendance_sessions/.test(sql)) {
                    return [attendanceRoster, []];
                }
                if (/SELECT s\.student_id/.test(sql)) {
                    return [roster, []];
                }
                return [[], []];
            },
            async getConnection() {
                return makeConnection();
            }
        };
    }
};

const databaseModule = new Module(databasePath, module);
databaseModule.filename = databasePath;
databaseModule.loaded = true;
databaseModule.exports = fakeDatabase;
require.cache[databasePath] = databaseModule;
process.env.JWT_SECRET = 'faculty-live-attendance-test-secret';

const facultyAcademicRoutes = require('../routes/facultyAcademicRoutes');
const studentPortalRoutes = require('../routes/studentPortalRoutes');

test.after(() => {
    delete require.cache[require.resolve('../routes/facultyAcademicRoutes')];
    delete require.cache[require.resolve('../routes/studentPortalRoutes')];
    delete require.cache[require.resolve('../middleware/auth')];
    if (previousRouteModule) {
        require.cache[require.resolve('../routes/facultyAcademicRoutes')] = previousRouteModule;
    }
    if (previousAuthModule) {
        require.cache[require.resolve('../middleware/auth')] = previousAuthModule;
    }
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

function facultyToken() {
    return jwt.sign(
        { role: 'faculty', user_id: 700, faculty_id: 12 },
        process.env.JWT_SECRET
    );
}

function studentToken() {
    return jwt.sign(
        { role: 'student', user_id: 701, student_id: 77 },
        process.env.JWT_SECRET
    );
}

function resetEvents() {
    databaseEvents.length = 0;
    sessionEvents.length = 0;
}

function appWithRoutes() {
    const app = express();
    app.use(express.json());
    app.use('/faculty-academics', facultyAcademicRoutes);
    return app;
}

test('faculty attendance roster is limited to the assigned subject and matching approved students', async () => {
    resetEvents();
    await withServer(appWithRoutes(), async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/faculty-academics/subjects/9/attendance?date=2026-12-10`,
            { headers: { Authorization: `Bearer ${facultyToken()}` } }
        );
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), attendanceRoster);
    });

    const assignedCheck = databaseEvents.find(({ sql }) => /SELECT 1 FROM faculty_subject/.test(sql));
    assert.deepEqual(assignedCheck.params, [12, 9]);
    const rosterQuery = databaseEvents.find(({ sql }) => /LEFT JOIN attendance_sessions/.test(sql));
    assert.deepEqual(rosterQuery.params, ['2026-12-10', 9]);
    assert.match(rosterQuery.sql, /WHEN 'CSE' THEN 'IT'/);
    assert.match(rosterQuery.sql, /WHEN 'ECE' THEN 'CE'/);
    assert.match(rosterQuery.sql, /u\.status = 'approved'/);
    assert.match(rosterQuery.sql, /legacy\.total_classes/);
    assert.match(rosterQuery.sql, /live\.attended_classes/);
});

test('live attendance rejects partial, duplicate, or invalid status submissions', async () => {
    resetEvents();
    await withServer(appWithRoutes(), async (baseUrl) => {
        const send = async (records) => fetch(`${baseUrl}/faculty-academics/attendance/session`, {
            method: 'PUT',
            headers: {
                Authorization: `Bearer ${facultyToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                subject_id: 9,
                attendance_date: '2026-12-10',
                records
            })
        });

        assert.equal((await send([{ student_id: 41, status: 'present' }])).status, 400);
        assert.equal((await send([
            { student_id: 41, status: 'present' },
            { student_id: 41, status: 'absent' }
        ])).status, 400);
        assert.equal((await send([
            { student_id: 41, status: 'present' },
            { student_id: 42, status: 'late' }
        ])).status, 400);
    });

    assert.equal(sessionEvents.length, 0);
    assert.equal(databaseEvents.filter(({ sql }) => /SELECT s\.student_id/.test(sql)).length, 1);
});

test('faculty can save and update the full attendance roster for a subject/date', async () => {
    resetEvents();
    const records = [
        { student_id: 41, status: 'present' },
        { student_id: 42, status: 'absent' }
    ];

    await withServer(appWithRoutes(), async (baseUrl) => {
        const send = async (statuses) => fetch(`${baseUrl}/faculty-academics/attendance/session`, {
            method: 'PUT',
            headers: {
                Authorization: `Bearer ${facultyToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                subject_id: 9,
                attendance_date: '2026-12-10',
                records: statuses
            })
        });

        const first = await send(records);
        assert.equal(first.status, 200);
        assert.match((await first.json()).message, /Attendance saved/);

        const updated = await send([
            { student_id: 41, status: 'absent' },
            { student_id: 42, status: 'present' }
        ]);
        assert.equal(updated.status, 200);
    });

    const sessionInsertions = sessionEvents.filter(({ type, sql }) =>
        type === 'query' && /INSERT INTO attendance_sessions/.test(sql)
    );
    assert.equal(sessionInsertions.length, 2);
    assert.ok(sessionInsertions.every(({ sql }) => /ON DUPLICATE KEY UPDATE/.test(sql)));
    assert.equal(
        sessionEvents.filter(({ type, sql }) =>
            type === 'query' && /DELETE FROM attendance_session_records/.test(sql)
        ).length,
        2
    );
    assert.equal(
        sessionEvents.filter(({ type, sql }) =>
            type === 'query' && /INSERT INTO attendance_session_records/.test(sql)
        ).length,
        2
    );
    assert.equal(sessionEvents.filter(({ type }) => type === 'commit').length, 2);
    assert.equal(sessionEvents.filter(({ type }) => type === 'release').length, 2);
});

test('faculty can record attendance for a past date', async () => {
    resetEvents();
    await withServer(appWithRoutes(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/faculty-academics/attendance/session`, {
            method: 'PUT',
            headers: {
                Authorization: `Bearer ${facultyToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                subject_id: 9,
                attendance_date: '2000-01-01',
                records: [
                    { student_id: 41, status: 'present' },
                    { student_id: 42, status: 'absent' }
                ]
            })
        });

        assert.equal(response.status, 200);
        assert.match((await response.json()).message, /Attendance saved/);
    });

    const sessionInsert = sessionEvents.find(({ type, sql }) =>
        type === 'query' && /INSERT INTO attendance_sessions/.test(sql)
    );
    assert.deepEqual(sessionInsert.params, [12, 9, '2000-01-01']);
});

test('live attendance validates actual calendar dates', async () => {
    resetEvents();
    await withServer(appWithRoutes(), async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/faculty-academics/subjects/9/attendance?date=2026-02-30`,
            { headers: { Authorization: `Bearer ${facultyToken()}` } }
        );
        assert.equal(response.status, 400);
    });
    assert.equal(databaseEvents.filter(({ sql }) => /SELECT 1 FROM faculty_subject/.test(sql)).length, 0);
});

test('faculty attendance UI has date-specific roll-call and requires every student status', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const html = fs.readFileSync(
        path.join(__dirname, '..', '..', 'frontend', 'faculty-academics.html'),
        'utf8'
    );
    const script = fs.readFileSync(
        path.join(__dirname, '..', '..', 'frontend', 'faculty-academics.js'),
        'utf8'
    );

    assert.match(html, /id="attendanceDate"/);
    assert.match(html, /Select a past or current date/);
    assert.match(html, /id="saveAttendanceBtn"/);
    assert.match(html, /id="markAllPresentBtn"/);
    assert.match(html, /id="markAllAbsentBtn"/);
    assert.match(html, /<th>Total Classes<\/th>/);
    assert.match(html, /<th>Attended Classes<\/th>/);
    assert.match(script, /addCell\(row, student\.total_classes\)/);
    assert.match(script, /addCell\(row, student\.attended_classes\)/);
    assert.match(script, /function markAllAttendance\(status\)/);
    assert.match(script, /attendance-choice-button/);
    assert.match(script, /setAttribute\('aria-pressed'/);
    assert.match(script, /input\.dataset\.initialStatus = savedStatus/);
    assert.doesNotMatch(script, /attendance-status-select/);
    assert.match(script, /'present', 'Present'/);
    assert.match(script, /'absent', 'Absent'/);
    assert.match(script, /Mark every student as present or absent before saving/);
    assert.match(script, /\/attendance\/session/);
});

test('student attendance summary combines saved class records with legacy totals using token identity', async () => {
    resetEvents();
    const app = express();
    app.use('/student-portal', studentPortalRoutes);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/student-portal/attendance?student_id=999`,
            { headers: { Authorization: `Bearer ${studentToken()}` } }
        );
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), returnedAttendanceSummary);
    });

    const query = databaseEvents.find(({ sql }) =>
        /FROM subjects sub/.test(sql) && /attendance_session_records/.test(sql)
    );
    assert.deepEqual(query.params, [77, 77]);
    assert.match(query.sql, /SUM\(asr\.status = 'present'\)/);
    assert.match(query.sql, /COALESCE\(legacy\.total_classes, 0\)/);
    assert.match(query.sql, /COALESCE\(live\.total_classes, 0\)/);
});
