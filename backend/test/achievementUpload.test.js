const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const path = require('path');
const {
    MAX_FILE_SIZE,
    uploadDirectory,
    receiveAchievementPdf,
    isPdfFile,
    removeAchievementPdf
} = require('../middleware/achievementUpload');

test('achievement upload accepts PDF content and rejects invalid or oversized files', async (t) => {
    const app = express();
    app.post('/certificate', receiveAchievementPdf, async (req, res) => {
        if (!(await isPdfFile(req.file.path))) {
            await removeAchievementPdf(req.file);
            return res.status(400).json({ message: 'Invalid PDF' });
        }
        res.status(201).json({ filename: req.file.filename });
    });

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const endpoint = `http://127.0.0.1:${server.address().port}/certificate`;

    const validForm = new FormData();
    validForm.append(
        'certificate',
        new Blob(['%PDF-1.7\nsample'], { type: 'application/pdf' }),
        'award.pdf'
    );
    const validResponse = await fetch(endpoint, { method: 'POST', body: validForm });
    assert.equal(validResponse.status, 201);
    const { filename } = await validResponse.json();
    assert.match(filename, /^[a-f0-9]{32}\.pdf$/);
    assert.equal(await isPdfFile(path.join(uploadDirectory, filename)), true);
    await removeAchievementPdf({ path: path.join(uploadDirectory, filename) });

    const invalidForm = new FormData();
    invalidForm.append(
        'certificate',
        new Blob(['not a PDF'], { type: 'application/pdf' }),
        'award.pdf'
    );
    const invalidResponse = await fetch(endpoint, { method: 'POST', body: invalidForm });
    assert.equal(invalidResponse.status, 400);

    const oversizedForm = new FormData();
    const oversizedContent = Buffer.alloc(MAX_FILE_SIZE + 1);
    oversizedContent.write('%PDF-');
    oversizedForm.append(
        'certificate',
        new Blob([oversizedContent], { type: 'application/pdf' }),
        'large.pdf'
    );
    const oversizedResponse = await fetch(endpoint, {
        method: 'POST',
        body: oversizedForm
    });
    assert.equal(oversizedResponse.status, 413);
});
