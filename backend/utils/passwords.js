const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const derivedKey = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);

    return `scrypt$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

function generateTemporaryPassword() {
    return crypto.randomBytes(24).toString('hex');
}

async function verifyPassword(password, storedPassword) {
    if (typeof password !== 'string' || typeof storedPassword !== 'string') {
        return { valid: false, needsUpgrade: false };
    }

    if (!storedPassword.startsWith('scrypt$')) {
        const attempted = Buffer.from(password);
        const stored = Buffer.from(storedPassword);
        const valid = attempted.length === stored.length &&
            crypto.timingSafeEqual(attempted, stored);

        return { valid, needsUpgrade: valid };
    }

    const [, saltHex, keyHex, ...extra] = storedPassword.split('$');
    if (
        extra.length > 0 ||
        !/^[a-f0-9]{32}$/i.test(saltHex || '') ||
        !/^[a-f0-9]{128}$/i.test(keyHex || '')
    ) {
        return { valid: false, needsUpgrade: false };
    }

    const salt = Buffer.from(saltHex, 'hex');
    const storedKey = Buffer.from(keyHex, 'hex');
    const attemptedKey = await scrypt(password, salt, storedKey.length, SCRYPT_OPTIONS);

    return {
        valid: crypto.timingSafeEqual(attemptedKey, storedKey),
        needsUpgrade: false
    };
}

module.exports = { hashPassword, verifyPassword, generateTemporaryPassword };
