const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const uploadRoot = process.env.UPLOADS_DIR
    ? path.dirname(path.resolve(process.env.UPLOADS_DIR))
    : path.join(__dirname, '..', 'uploads');
const documentsDirectory = path.join(uploadRoot, 'documents');

const upload = multer({
    storage: multer.diskStorage({
        destination(req, file, callback) {
            fs.mkdir(documentsDirectory, { recursive: true }, (error) => {
                callback(error, documentsDirectory);
            });
        },
        filename(req, file, callback) {
            callback(null, `${crypto.randomBytes(16).toString('hex')}.pdf`);
        }
    }),
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter(req, file, callback) {
        if (
            file.mimetype !== 'application/pdf' ||
            path.extname(file.originalname).toLowerCase() !== '.pdf'
        ) {
            const error = new Error('Only PDF files are allowed');
            error.code = 'INVALID_DOCUMENT_TYPE';
            return callback(error);
        }
        callback(null, true);
    }
});

function receiveDocumentPdf(req, res, next) {
    upload.single('pdf')(req, res, (error) => {
        if (error) {
            if (error instanceof multer.MulterError) {
                const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
                const message = status === 413
                    ? 'PDF file must not exceed 10 MB'
                    : error.message;
                return res.status(status).json({ message });
            }
            if (error.code === 'INVALID_DOCUMENT_TYPE') {
                return res.status(400).json({ message: error.message });
            }
            console.error('Document upload error:', error);
            return res.status(500).json({ message: 'Unable to store PDF file' });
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

function getDocumentPath(filename) {
    if (!/^[a-f0-9]{32}\.pdf$/i.test(filename || '')) {
        return null;
    }

    return path.join(documentsDirectory, filename);
}

async function removeDocumentPdf(filename) {
    const filePath = getDocumentPath(filename);
    if (!filePath) {
        console.error('Invalid stored PDF filename');
        return false;
    }

    try {
        await fs.promises.unlink(filePath);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return true;
        console.error('Document PDF cleanup error:', error);
        return false;
    }
}

module.exports = {
    documentsDirectory,
    getDocumentPath,
    isPdfFile,
    receiveDocumentPdf,
    removeDocumentPdf
};
