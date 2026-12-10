const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const Module = require('node:module');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousSecret = process.env.JWT_SECRET;
const queryCalls = [];
const accountRoles = new Map([[7, 'student']]);
let ownedAchievementId = 71;
let certificateFile = null;
let transactionEvents = [];

function makeConnection() {
    return {
        async beginTransaction() {
            transactionEvents.push('begin');
        },
        async query(sql, params = []) {
            queryCalls.push({ sql, params });
            if (/SELECT certificate_file/.test(sql)) {
                const isOwned = Number(params[0]) === ownedAchievementId &&
                    Number(params[1]) === 42;
                return [isOwned ? [{ certificate_file: certificateFile }] : [], []];
            }
            if (/INSERT INTO student_achievements/.test(sql)) {
                return [{ insertId: 88 }, []];
            }
            if (/DELETE FROM student_achievements/.test(sql)) {
                return [{ affectedRows: 1 }, []];
            }
            return [{ affectedRows: 1 }, []];
        },
        async commit() {
            transactionEvents.push('commit');
        },
        async rollback() {
            transactionEvents.push('rollback');
        },
        release() {
            transactionEvents.push('release');
        }
    };
}

const fakeDatabase = {
    query(sql, params, callback) {
        if (/SELECT role FROM users/.test(sql)) {
            const role = accountRoles.get(params[0]);
            callback(null, role ? [{ role }] : []);
            return;
        }
        callback(null, []);
    },
    promise() {
        return {
            async query(sql, params) {
                queryCalls.push({ sql, params });
                if (/INSERT INTO student_achievements/.test(sql)) {
                    return [{ insertId: 88 }, []];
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
process.env.JWT_SECRET = 'student-achievement-crud-test-secret';

const studentPortalRoutes = require('../routes/studentPortalRoutes');
const { uploadDirectory } = require('../middleware/achievementUpload');

test.after(() => {
    delete require.cache[require.resolve('../routes/studentPortalRoutes')];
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

function studentToken() {
    return jwt.sign(
        { role: 'student', user_id: 7, student_id: 42 },
        process.env.JWT_SECRET
    );
}

function resetState() {
    queryCalls.length = 0;
    transactionEvents = [];
    ownedAchievementId = 71;
    certificateFile = null;
}

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/student-portal', studentPortalRoutes);
    return app;
}

test('student can submit a valid achievement through the existing endpoint', async () => {
    resetState();
    await withServer(makeApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/student-portal/achievements`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${studentToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                title: 'Academic award',
                category: 'Academic',
                achievement_date: '2026-04-15',
                description: 'First place'
            })
        });
        assert.equal(response.status, 201);
        assert.equal((await response.json()).achievement_id, 88);
    });

    const insert = queryCalls.find(({ sql }) => /INSERT INTO student_achievements/.test(sql));
    assert.ok(insert);
    assert.equal(insert.params[0], 42);
});

test('student can update only their own achievement using their token identity', async () => {
    resetState();
    await withServer(makeApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/student-portal/achievements/71`, {
            method: 'PUT',
            headers: {
                Authorization: `Bearer ${studentToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                title: 'Updated award',
                category: 'Academic',
                achievement_date: '2026-04-15',
                description: 'Updated details',
                certificate_link: ''
            })
        });
        assert.equal(response.status, 200);
        assert.match((await response.json()).message, /updated successfully/);
    });

    const update = queryCalls.find(({ sql }) => /UPDATE student_achievements/.test(sql));
    assert.ok(update);
    assert.deepEqual(update.params, [
        'Updated award',
        'Academic',
        '2026-04-15',
        'Updated details',
        null,
        null,
        71,
        42
    ]);
    assert.deepEqual(transactionEvents, ['begin', 'commit', 'release']);
});

test('student can delete their own achievement and its associated PDF', async () => {
    resetState();
    const fileName = `${crypto.randomBytes(16).toString('hex')}.pdf`;
    const filePath = path.join(uploadDirectory, fileName);
    await fs.mkdir(uploadDirectory, { recursive: true });
    await fs.writeFile(filePath, '%PDF-test');
    certificateFile = fileName;

    try {
        await withServer(makeApp(), async (baseUrl) => {
            const response = await fetch(`${baseUrl}/student-portal/achievements/71`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${studentToken()}` }
            });
            assert.equal(response.status, 200);
            assert.match((await response.json()).message, /deleted successfully/);
        });

        const deletion = queryCalls.find(({ sql }) => /DELETE FROM student_achievements/.test(sql));
        assert.ok(deletion);
        assert.deepEqual(deletion.params, [71, 42]);
        assert.deepEqual(transactionEvents, ['begin', 'commit', 'release']);
        await assert.rejects(fs.access(filePath));
    } finally {
        await fs.rm(filePath, { force: true });
    }
});

test('student cannot edit or delete another student\'s achievement', async () => {
    resetState();
    ownedAchievementId = 99;
    await withServer(makeApp(), async (baseUrl) => {
        const headers = {
            Authorization: `Bearer ${studentToken()}`,
            'Content-Type': 'application/json'
        };
        const update = await fetch(`${baseUrl}/student-portal/achievements/71`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
                title: 'Updated award',
                category: 'Academic',
                achievement_date: '2026-04-15',
                description: 'Updated details'
            })
        });
        assert.equal(update.status, 404);
        assert.match((await update.json()).message, /Achievement not found/);

        const deletion = await fetch(`${baseUrl}/student-portal/achievements/71`, {
            method: 'DELETE',
            headers
        });
        assert.equal(deletion.status, 404);
        assert.match((await deletion.json()).message, /Achievement not found/);
    });

    assert.equal(
        queryCalls.some(({ sql }) =>
            /(?:UPDATE|DELETE) student_achievements/.test(sql)
        ),
        false
    );
    assert.deepEqual(transactionEvents, [
        'begin', 'rollback', 'release',
        'begin', 'rollback', 'release'
    ]);
});
