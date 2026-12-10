const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousSecret = process.env.JWT_SECRET;
const accountRoles = new Map([
    [200, 'student'],
    [300, 'faculty'],
    [900, 'admin']
]);
const events = [];
let failOnTable = null;
let profileExists = true;

function makeConnection() {
    let pendingAccountDelete = null;
    return {
        async beginTransaction() {
            events.push({ type: 'begin' });
        },
        async query(sql, params = []) {
            events.push({ type: 'query', sql, params });

            if (/SELECT user_id FROM students/.test(sql)) {
                return [profileExists ? [{ user_id: 200 }] : [], []];
            }
            if (/SELECT user_id FROM faculty/.test(sql)) {
                return [profileExists ? [{ user_id: 300 }] : [], []];
            }
            if (/SELECT role FROM users/.test(sql)) {
                const role = accountRoles.get(params[0]);
                return [role ? [{ role }] : [], []];
            }
            if (/SELECT certificate_file FROM student_achievements/.test(sql)) {
                return [[{ certificate_file: null }], []];
            }
            if (/SELECT attachment_file FROM (assignments|notices)/.test(sql)) {
                return [[], []];
            }

            const deleteMatch = sql.match(/^DELETE FROM ([a-z_]+)/i);
            if (deleteMatch && deleteMatch[1] === failOnTable) {
                throw new Error(`Simulated ${failOnTable} delete failure`);
            }
            if (deleteMatch && deleteMatch[1] === 'users') {
                pendingAccountDelete = params[0];
            }
            return [{ affectedRows: 1 }, []];
        },
        async commit() {
            if (pendingAccountDelete !== null) {
                accountRoles.delete(pendingAccountDelete);
            }
            events.push({ type: 'commit' });
        },
        async rollback() {
            events.push({ type: 'rollback' });
        },
        release() {
            events.push({ type: 'release' });
        }
    };
}

const fakeDatabase = {
    query(sql, params, callback) {
        events.push({ type: 'auth-query', sql, params });
        if (/SELECT role FROM users/.test(sql)) {
            const role = accountRoles.get(params[0]);
            callback(null, role ? [{ role }] : []);
            return;
        }
        callback(null, []);
    },
    promise() {
        return {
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
process.env.JWT_SECRET = 'account-deletion-test-secret';

const auth = require('../middleware/auth');
const studentRoutes = require('../routes/studentRoutes');
const facultyRoutes = require('../routes/facultyRoutes');

test.after(() => {
    delete require.cache[require.resolve('../middleware/auth')];
    delete require.cache[require.resolve('../routes/studentRoutes')];
    delete require.cache[require.resolve('../routes/facultyRoutes')];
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
        { role, user_id: userId, ...(studentId ? { student_id: studentId } : {}) },
        process.env.JWT_SECRET
    );
}

function resetState() {
    events.length = 0;
    failOnTable = null;
    profileExists = true;
    accountRoles.set(200, 'student');
    accountRoles.set(300, 'faculty');
    accountRoles.set(900, 'admin');
}

function deletedTables() {
    return events
        .filter((event) => event.type === 'query' && /^DELETE FROM/.test(event.sql))
        .map((event) => event.sql.match(/^DELETE FROM ([a-z_]+)/i)[1]);
}

test('student deletion removes linked data and login atomically, then revokes its token', async () => {
    resetState();
    const app = express();
    app.use('/students', studentRoutes);
    app.get('/protected', auth, (req, res) => res.sendStatus(204));
    const adminToken = tokenFor('admin', 900);
    const studentToken = tokenFor('student', 200, 44);

    await withServer(app, async (baseUrl) => {
        const deletion = await fetch(`${baseUrl}/students/44`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(deletion.status, 200);
        assert.match((await deletion.json()).message, /account and all linked information/);

        assert.deepEqual(deletedTables(), [
            'student_achievements',
            'attendance_session_records',
            'attendance',
            'marks',
            'fees',
            'notices',
            'students',
            'users'
        ]);
        assert.equal(events.filter((event) => event.type === 'commit').length, 1);
        assert.equal(events.filter((event) => event.type === 'release').length, 1);

        const oldSession = await fetch(`${baseUrl}/protected`, {
            headers: { Authorization: `Bearer ${studentToken}` }
        });
        assert.equal(oldSession.status, 401);
    });
});

test('faculty deletion removes authored records and account but preserves shared timetable and subjects', async () => {
    resetState();
    const app = express();
    app.use('/faculty', facultyRoutes);
    app.get('/protected', auth, (req, res) => res.sendStatus(204));
    const adminToken = tokenFor('admin', 900);
    const facultyToken = tokenFor('faculty', 300);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/faculty/81`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(response.status, 200);
        assert.match((await response.json()).message, /account and all linked information/);

        const oldSession = await fetch(`${baseUrl}/protected`, {
            headers: { Authorization: `Bearer ${facultyToken}` }
        });
        assert.equal(oldSession.status, 401);
    });

    assert.deepEqual(deletedTables(), [
        'assignments',
        'attendance',
        'attendance_sessions',
        'marks',
        'faculty_subject',
        'notices',
        'faculty',
        'users'
    ]);
    assert.equal(events.filter((event) => event.type === 'commit').length, 1);
});

test('failed linked-record deletion rolls back without deleting the student account', async () => {
    resetState();
    failOnTable = 'marks';
    const app = express();
    app.use('/students', studentRoutes);
    const adminToken = tokenFor('admin', 900);
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
        await withServer(app, async (baseUrl) => {
            const response = await fetch(`${baseUrl}/students/44`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${adminToken}` }
            });
            assert.equal(response.status, 500);
            assert.match((await response.json()).message, /Unable to delete student/);
        });
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(events.filter((event) => event.type === 'rollback').length, 1);
    assert.equal(events.filter((event) => event.type === 'commit').length, 0);
    assert.equal(accountRoles.get(200), 'student');
    assert.equal(events.filter((event) => event.type === 'release').length, 1);
});

test('deletion refuses to remove a profile linked to a different account role', async () => {
    resetState();
    accountRoles.set(200, 'admin');
    const app = express();
    app.use('/students', studentRoutes);
    const adminToken = tokenFor('admin', 900);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/students/44`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(response.status, 409);
        assert.match((await response.json()).message, /role does not match/);
    });

    assert.deepEqual(deletedTables(), []);
    assert.equal(events.filter((event) => event.type === 'rollback').length, 1);
});
