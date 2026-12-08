const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword } = require('../utils/passwords');

test('hashed password verifies without requesting migration', async () => {
    const stored = await hashPassword('correct horse battery staple');

    assert.match(stored, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    assert.deepEqual(
        await verifyPassword('correct horse battery staple', stored),
        { valid: true, needsUpgrade: false }
    );
    assert.deepEqual(
        await verifyPassword('wrong password', stored),
        { valid: false, needsUpgrade: false }
    );
});

test('legacy plaintext verifies and is marked for migration only after a match', async () => {
    assert.deepEqual(
        await verifyPassword('legacy-password', 'legacy-password'),
        { valid: true, needsUpgrade: true }
    );
    assert.deepEqual(
        await verifyPassword('incorrect', 'legacy-password'),
        { valid: false, needsUpgrade: false }
    );
});
