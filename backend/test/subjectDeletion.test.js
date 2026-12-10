const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousSecret = process.env.JWT_SECRET;
const events = [];
let failOnTable = null;
let subjectExists = true;

function makeConnection() {
    return {
        async beginTransaction() {
            events.push({ type: 'begin' });
        },
        async query(sql, params = []) {
            events.push({ type: 'query', sql, params });
            if (/SELECT subject_id FROM subjects/.test(sql)) {
                return [subjectExists ? [{ subject_id: params[0] }] : [], []];
            }
            if (/SELECT attachment_file FROM (assignments|notices)/.test(sql)) {
                return [[], []];
            }

            const deleteMatch = sql.match(/^DELETE FROM ([a-z_]+)/i);
            if (deleteMatch && deleteMatch[1] === failOnTable) {
                throw new Error(`Simulated ${failOnTable} delete failure`);
            }
            return [{ affectedRows: 1 }, []];
        },
        async commit() {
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
        if (/SELECT role FROM users/.test(sql)) {
            callback(null, params[0] === 900 ? [{ role: 'admin' }] : []);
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
process.env.JWT_SECRET = 'subject-deletion-test-secret';

const subjectRoutes = require('../routes/subjectRoutes');

test.after(() => {
    delete require.cache[require.resolve('../routes/subjectRoutes')];
    delete require.cache[require.resolve('../middleware/auth')];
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

function adminToken() {
    return jwt.sign(
        { role: 'admin', user_id: 900 },
        process.env.JWT_SECRET
    );
}

function resetState() {
    events.length = 0;
    failOnTable = null;
    subjectExists = true;
}

function deletedTables() {
    return events
        .filter((event) => event.type === 'query' && /^DELETE FROM/.test(event.sql))
        .map((event) => event.sql.match(/^DELETE FROM ([a-z_]+)/i)[1]);
}

test('subject deletion transaction removes every linked subject record before the subject', async () => {
    resetState();
    const app = express();
    app.use('/subjects', subjectRoutes);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/subjects/23`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken()}` }
        });
        assert.equal(response.status, 200);
        assert.match((await response.json()).message, /all linked timetable, assignment/);
    });

    assert.deepEqual(deletedTables(), [
        'assignments',
        'notices',
        'attendance',
        'attendance_sessions',
        'marks',
        'timetable',
        'faculty_subject',
        'subjects'
    ]);
    assert.equal(events.filter((event) => event.type === 'commit').length, 1);
    assert.equal(events.filter((event) => event.type === 'rollback').length, 0);
    assert.equal(events.filter((event) => event.type === 'release').length, 1);
});

test('subject deletion rolls back linked records if any dependent delete fails', async () => {
    resetState();
    failOnTable = 'marks';
    const app = express();
    app.use('/subjects', subjectRoutes);
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
        await withServer(app, async (baseUrl) => {
            const response = await fetch(`${baseUrl}/subjects/23`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${adminToken()}` }
            });
            assert.equal(response.status, 500);
            assert.match((await response.json()).message, /Unable to delete subject/);
        });
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(events.filter((event) => event.type === 'rollback').length, 1);
    assert.equal(events.filter((event) => event.type === 'commit').length, 0);
    assert.equal(events.filter((event) => event.type === 'release').length, 1);
});

test('subject deletion returns 404 without deleting records when the subject is missing', async () => {
    resetState();
    subjectExists = false;
    const app = express();
    app.use('/subjects', subjectRoutes);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/subjects/23`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken()}` }
        });
        assert.equal(response.status, 404);
        assert.match((await response.json()).message, /Subject not found/);
    });

    assert.deepEqual(deletedTables(), []);
    assert.equal(events.filter((event) => event.type === 'rollback').length, 1);
});
