const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const uploadDirectory = process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(__dirname, '..', 'uploads', 'achievements');

const storage = multer.diskStorage({
    destination(req, file, callback) {
        fs.mkdir(uploadDirectory, { recursive: true }, (error) => {
            callback(error, uploadDirectory);
        });
    },
    filename(req, file, callback) {
        callback(null, `${crypto.randomBytes(16).toString('hex')}.pdf`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter(req, file, callback) {
        if (
            file.mimetype !== 'application/pdf' ||
            path.extname(file.originalname).toLowerCase() !== '.pdf'
        ) {
            const error = new Error('Certificate must be a PDF file');
            error.code = 'INVALID_CERTIFICATE_TYPE';
            return callback(error);
        }
        callback(null, true);
    }
});

function receiveAchievementPdf(req, res, next) {
    upload.single('certificate')(req, res, (error) => {
        if (error) {
            if (error instanceof multer.MulterError) {
                const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
                const message = status === 413
                    ? 'Certificate PDF must not exceed 10 MB'
                    : error.message;
                return res.status(status).json({ message });
            }
            if (error.code === 'INVALID_CERTIFICATE_TYPE') {
                return res.status(400).json({ message: error.message });
            }
            console.error('Achievement upload error:', error);
            return res.status(500).json({ message: 'Unable to store certificate PDF' });
        }
        next();
    });
}

async function isPdfFile(filePath) {
    const handle = await fs.promises.open(filePath, 'r');
    try {
        const header = Buffer.alloc(5);
        const { bytesRead } = await handle.read(header, 0, header.length, 0);
        return bytesRead === header.length && header.toString('ascii') === '%PDF-';
    } finally {
        await handle.close();
    }
}

async function removeAchievementPdf(file) {
    if (!file) return true;
    try {
        await fs.promises.unlink(file.path);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return true;
        console.error('Achievement file cleanup error:', error);
        return false;
    }
}

module.exports = {
    MAX_FILE_SIZE,
    uploadDirectory,
    receiveAchievementPdf,
    isPdfFile,
    removeAchievementPdf
};
