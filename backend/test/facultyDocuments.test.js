const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const {
    documentsDirectory,
    removeDocumentPdf
} = require('../middleware/documentUpload');

const databasePath = require.resolve('../config/db');
const previousDatabaseModule = require.cache[databasePath];
const previousSecret = process.env.JWT_SECRET;
const queryCalls = [];
const documentFilename = `${crypto.randomBytes(16).toString('hex')}.pdf`;
const documentPath = path.join(documentsDirectory, documentFilename);

const fakeDatabase = {
    query(sql, params, callback) {
        const roles = { 100: 'student', 101: 'student', 200: 'faculty' };
        const role = /SELECT role FROM users/.test(sql) ? roles[params[0]] : null;
        callback(null, role ? [{ role }] : []);
    },
    promise() {
        return {
            async query(sql, params = []) {
                queryCalls.push({ sql, params });
                if (/SELECT n\.attachment_file/.test(sql)) {
                    return params[1] === 13 && params[0] === 17
                        ? [[{ attachment_file: documentFilename }], []]
                        : [[], []];
                }
                if (/FROM notices n/.test(sql)) {
                    return [[{
                        notice_id: 17,
                        title: 'Subject notice',
                        message: 'For enrolled students',
                        posted_by: 'Faculty',
                        posted_date: '2026-12-11',
                        subject_code: 'IT101',
                        subject_name: 'Programming',
                        has_attachment: 1
                    }], []];
                }
                if (/SELECT a\.attachment_file/.test(sql)) {
                    return params[1] === 13 && params[0] === 27
                        ? [[{ attachment_file: documentFilename }], []]
                        : [[], []];
                }
                if (/SELECT 1 FROM faculty_subject/.test(sql)) {
                    return [[{ assigned: 1 }], []];
                }
                if (/WHERE notice_id = \? AND user_id = \?/.test(sql)) {
                    return [[], []];
                }
                if (/INSERT INTO assignments/.test(sql)) {
                    return [{ insertId: 91, affectedRows: 1 }, []];
                }
                if (/INSERT INTO notices/.test(sql)) {
                    return [{ insertId: 92, affectedRows: 1 }, []];
                }
                return [[], []];
            }
        };
    }
};

const databaseModule = new Module(databasePath, module);
databaseModule.filename = databasePath;
databaseModule.loaded = true;
databaseModule.exports = fakeDatabase;
require.cache[databasePath] = databaseModule;
process.env.JWT_SECRET = 'faculty-documents-test-secret';

const studentPortalRoutes = require('../routes/studentPortalRoutes');
const facultyAcademicRoutes = require('../routes/facultyAcademicRoutes');

test.after(async () => {
    await removeDocumentPdf(documentFilename);
    delete require.cache[require.resolve('../routes/studentPortalRoutes')];
    delete require.cache[require.resolve('../routes/facultyAcademicRoutes')];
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

function tokenFor(role, userId, studentId) {
    return jwt.sign(
        {
            role,
            user_id: userId,
            ...(studentId ? { student_id: studentId } : {}),
            ...(role === 'faculty' ? { faculty_id: 22 } : {})
        },
        process.env.JWT_SECRET
    );
}

function appWithRoutes() {
    const app = express();
    app.use(express.json());
    app.use('/student-portal', studentPortalRoutes);
    app.use('/faculty-academics', facultyAcademicRoutes);
    return app;
}

async function createStoredPdf() {
    await fs.promises.mkdir(documentsDirectory, { recursive: true });
    await fs.promises.writeFile(documentPath, '%PDF-1.7\nsample document');
}

test('student notice and assignment PDF downloads require matching enrollment', async (t) => {
    queryCalls.length = 0;
    await createStoredPdf();
    t.after(() => removeDocumentPdf(documentFilename));
    const app = appWithRoutes();

    await withServer(app, async (baseUrl) => {
        const noticeResponse = await fetch(
            `${baseUrl}/student-portal/notices/17/attachment`,
            { headers: { Authorization: `Bearer ${tokenFor('student', 100, 13)}` } }
        );
        assert.equal(noticeResponse.status, 200);
        assert.match(noticeResponse.headers.get('content-disposition'), /notice-17\.pdf/);
        assert.match(await noticeResponse.text(), /^%PDF-1\.7/);

        const assignmentResponse = await fetch(
            `${baseUrl}/student-portal/assignments/27/attachment`,
            { headers: { Authorization: `Bearer ${tokenFor('student', 100, 13)}` } }
        );
        assert.equal(assignmentResponse.status, 200);
        assert.match(assignmentResponse.headers.get('content-disposition'), /assignment-27\.pdf/);
    });

    const downloadQueries = queryCalls.filter(({ sql }) =>
        /SELECT [na]\.attachment_file/.test(sql)
    );
    assert.deepEqual(downloadQueries.map(({ params }) => params), [
        [17, 13],
        [27, 13]
    ]);

    await withServer(app, async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/student-portal/assignments/27/attachment`,
            { headers: { Authorization: `Bearer ${tokenFor('student', 101, 14)}` } }
        );
        assert.equal(response.status, 404);
    });
});

test('student notice list scopes faculty notices to authenticated enrollment', async () => {
    queryCalls.length = 0;
    const app = appWithRoutes();

    await withServer(app, async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/student-portal/notices?student_id=999`,
            { headers: { Authorization: `Bearer ${tokenFor('student', 100, 13)}` } }
        );
        assert.equal(response.status, 200);
        assert.equal((await response.json())[0].notice_id, 17);
    });

    const noticeQuery = queryCalls.find(({ sql }) =>
        /FROM notices n/.test(sql)
    );
    assert.deepEqual(noticeQuery.params, [13]);
    assert.match(noticeQuery.sql, /n\.subject_id IS NULL/);
    assert.match(noticeQuery.sql, /enrolled\.subject_id = n\.subject_id/);
});

test('faculty cannot edit another author’s notice', async () => {
    const app = appWithRoutes();
    const body = new FormData();
    body.append('subject_id', '9');
    body.append('title', 'Changed title');
    body.append('message', 'Changed message');

    await withServer(app, async (baseUrl) => {
        const response = await fetch(
            `${baseUrl}/faculty-academics/notices/17`,
            {
                method: 'PUT',
                headers: { Authorization: `Bearer ${tokenFor('faculty', 200)}` },
                body
            }
        );
        assert.equal(response.status, 404);
        assert.match((await response.json()).message, /Your notice was not found/);
    });

    const ownershipQuery = queryCalls.find(({ sql }) =>
        /WHERE notice_id = \? AND user_id = \?/.test(sql)
    );
    assert.deepEqual(ownershipQuery.params, [17, 200]);
});

test('faculty can post an assigned-subject notice with a validated PDF', async (t) => {
    queryCalls.length = 0;
    t.after(async () => {
        const inserted = queryCalls.find(({ sql }) => /INSERT INTO notices/.test(sql));
        if (inserted) await removeDocumentPdf(inserted.params[5]);
    });
    const app = appWithRoutes();
    const body = new FormData();
    body.append('subject_id', '9');
    body.append('title', 'Exam schedule');
    body.append('message', 'The exam starts at 10 AM.');
    body.append(
        'pdf',
        new Blob(['%PDF-1.7\nnotice'], { type: 'application/pdf' }),
        'schedule.pdf'
    );

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/faculty-academics/notices`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokenFor('faculty', 200)}` },
            body
        });
        assert.equal(response.status, 201);
        assert.match((await response.json()).message, /Notice posted/);
    });

    const insert = queryCalls.find(({ sql }) => /INSERT INTO notices/.test(sql));
    assert.deepEqual(insert.params.slice(0, 5), [
        'Exam schedule',
        'The exam starts at 10 AM.',
        'Faculty',
        200,
        9
    ]);
    assert.match(insert.params[5], /^[a-f0-9]{32}\.pdf$/);
});

test('faculty assignment PDF upload stores a validated PDF attachment', async (t) => {
    queryCalls.length = 0;
    t.after(async () => {
        const inserted = queryCalls.find(({ sql }) => /INSERT INTO assignments/.test(sql));
        if (inserted) await removeDocumentPdf(inserted.params[5]);
    });
    const app = appWithRoutes();
    const body = new FormData();
    body.append('subject_id', '9');
    body.append('title', 'Project');
    body.append('description', 'Submit the report');
    body.append('due_date', '2026-12-20');
    body.append(
        'pdf',
        new Blob(['%PDF-1.7\nassignment'], { type: 'application/pdf' }),
        'project.pdf'
    );

    await withServer(app, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/faculty-academics/assignments`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokenFor('faculty', 200)}` },
            body
        });
        assert.equal(response.status, 201);
        assert.match((await response.json()).message, /Assignment added/);
    });

    const insert = queryCalls.find(({ sql }) => /INSERT INTO assignments/.test(sql));
    assert.match(insert.params[5], /^[a-f0-9]{32}\.pdf$/);
    assert.equal(
        (await fs.promises.readFile(path.join(documentsDirectory, insert.params[5]))).toString('ascii', 0, 5),
        '%PDF-'
    );
});
