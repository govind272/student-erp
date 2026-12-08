const test = require('node:test');
const assert = require('node:assert/strict');
const requireRole = require('../middleware/requireRole');

function responseRecorder() {
    return {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test('role guard rejects unauthenticated and unauthorized requests', () => {
    const guard = requireRole('admin');
    const unauthenticatedResponse = responseRecorder();
    guard({}, unauthenticatedResponse, () => assert.fail('next should not be called'));
    assert.equal(unauthenticatedResponse.statusCode, 401);

    const forbiddenResponse = responseRecorder();
    guard(
        { user: { role: 'student' } },
        forbiddenResponse,
        () => assert.fail('next should not be called')
    );
    assert.equal(forbiddenResponse.statusCode, 403);
});

test('role guard passes requests with an allowed role', () => {
    let passed = false;
    requireRole('admin')({ user: { role: 'admin' } }, responseRecorder(), () => {
        passed = true;
    });
    assert.equal(passed, true);
});
