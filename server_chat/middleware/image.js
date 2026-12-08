const multer = require('multer');
const crypto = require('crypto-js');
const fs = require('fs/promises');
const path = require('path');

const uploadDirectory = path.join(__dirname, '..', 'upload', 'img');
const allowedMimeToExtension = {
  'application/pdf': '.pdf',
  'image/jpg': '.jpg',
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/x-png': '.png',
};
const allowedOriginalExtensions = new Set(['.pdf', '.jpg', '.png']);
const maxFileSizeBytes = 30 * 1024 * 1024;

const invalidExtensionMessage =
  '\u0e2d\u0e19\u0e38\u0e0d\u0e32\u0e15\u0e43\u0e2b\u0e49\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14\u0e40\u0e09\u0e1e\u0e32\u0e30\u0e44\u0e1f\u0e25\u0e4c .pdf, .jpg, .jpeg \u0e2b\u0e23\u0e37\u0e2d .png \u0e40\u0e17\u0e48\u0e32\u0e19\u0e31\u0e49\u0e19';
const invalidContentMessage =
  '\u0e44\u0e1f\u0e25\u0e4c\u0e19\u0e35\u0e49\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e44\u0e1f\u0e25\u0e4c PDF \u0e2b\u0e23\u0e37\u0e2d\u0e23\u0e39\u0e1b\u0e20\u0e32\u0e1e\u0e17\u0e35\u0e48\u0e2d\u0e19\u0e38\u0e0d\u0e32\u0e15 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14 .pdf, .jpg, .jpeg \u0e2b\u0e23\u0e37\u0e2d .png \u0e40\u0e17\u0e48\u0e32\u0e19\u0e31\u0e49\u0e19';

const getExtensionFromMimeType = (mimetype) =>
  allowedMimeToExtension[String(mimetype || '').toLowerCase()] || '';

const normalizeAllowedExtension = (extension) => {
  const normalizedExtension = String(extension || '').toLowerCase();

  if (normalizedExtension === '.jpeg') {
    return '.jpg';
  }

  return normalizedExtension;
};

const getExtensionFromOriginalName = (originalname) =>
  normalizeAllowedExtension(path.extname(originalname || ''));

const detectAllowedExtensionFromBuffer = (buffer) => {
  if (!buffer || buffer.length < 4) {
    return '';
  }

  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return '.pdf';
  }

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return '.png';
  }

  return '';
};

const cleanupFiles = async (files = []) => {
  await Promise.all(
    files.map(async (file) => {
      if (!file?.path) {
        return;
      }

      try {
        await fs.unlink(file.path);
      } catch (_) {
        // Ignore cleanup failures because the request is already being rejected.
      }
    }),
  );
};

const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    fs.mkdir(uploadDirectory, { recursive: true })
      .then(() => cb(null, uploadDirectory))
      .catch((error) => cb(error));
  },
  filename: function (_req, file, cb) {
    const randomString = crypto.lib.WordArray.random(6).toString(crypto.enc.Hex);
    const normalizedExtension =
      getExtensionFromMimeType(file.mimetype) ||
      getExtensionFromOriginalName(file.originalname) ||
      '.bin';
    cb(null, `${randomString}-${Date.now()}${normalizedExtension}`);
  },
});

const uploadEngine = multer({
  storage,
  limits: {
    files: 10,
    fileSize: maxFileSizeBytes,
  },
  fileFilter: (_req, file, cb) => {
    const normalizedExtension = getExtensionFromOriginalName(file.originalname);
    const expectedExtension = getExtensionFromMimeType(file.mimetype);

    if (!allowedOriginalExtensions.has(normalizedExtension)) {
      console.warn('Chat upload rejected by extension', {
        originalname: file.originalname,
        mimetype: file.mimetype,
      });
      return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'image'), false);
    }

    if (!expectedExtension) {
      console.warn('Chat upload accepted with unknown mimetype', {
        originalname: file.originalname,
        mimetype: file.mimetype,
      });
      return cb(null, true);
    }

    if (expectedExtension !== normalizedExtension) {
      console.warn('Chat upload accepted with mismatched mimetype', {
        originalname: file.originalname,
        mimetype: file.mimetype,
        normalizedExtension,
        expectedExtension,
      });
    }

    return cb(null, true);
  },
});

const uploadImages = (req, res, next) => {
  uploadEngine.array('image', 10)(req, res, async (error) => {
    if (error instanceof multer.MulterError) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? '\u0e02\u0e19\u0e32\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e23\u0e39\u0e1b\u0e20\u0e32\u0e1e\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e40\u0e01\u0e34\u0e19 30 MB'
          : invalidExtensionMessage;
      return res.status(400).json({ status: false, message });
    }

    if (error) {
      return res.status(400).json({
        status: false,
        message: invalidExtensionMessage,
      });
    }

    try {
      const uploadedFiles = Array.isArray(req.files) ? req.files : [];
      for (const file of uploadedFiles) {
        const fileHandle = await fs.open(file.path, 'r');
        try {
          const buffer = Buffer.alloc(16);
          await fileHandle.read(buffer, 0, 16, 0);
          const detectedExtension = detectAllowedExtensionFromBuffer(buffer);
          const actualExtension = normalizeAllowedExtension(
            path.extname(file.filename || ''),
          );

          if (!detectedExtension || detectedExtension !== actualExtension) {
            console.warn('Chat upload rejected by file signature', {
              originalname: file.originalname,
              storedFilename: file.filename,
              mimetype: file.mimetype,
              detectedExtension,
              actualExtension,
            });
            await cleanupFiles(uploadedFiles);
            return res.status(400).json({
              status: false,
              message: invalidContentMessage,
            });
          }
        } finally {
          await fileHandle.close();
        }
      }

      return next();
    } catch (_) {
      await cleanupFiles(req.files);
      return res.status(500).json({
        status: false,
        message:
          '\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e1a\u0e44\u0e1f\u0e25\u0e4c\u0e17\u0e35\u0e48\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14\u0e44\u0e14\u0e49',
      });
    }
  });
};

module.exports = uploadImages;
