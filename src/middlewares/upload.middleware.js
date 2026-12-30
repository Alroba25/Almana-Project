const multer = require('multer');
const { ApiError } = require('../utils/ApiError');

const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * Verifies actual image file signature (magic bytes) to prevent spoofed MIME types.
 */
function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'jpeg', mimeType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { format: 'png', mimeType: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', mimeType: 'image/webp' };
  }

  return null;
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(
        ApiError.badRequest(
          'Unsupported image format. Only JPEG, PNG, and WebP images are allowed',
          [{ field: 'image', code: 'INVALID_IMAGE_TYPE' }],
        ),
      );
      return;
    }
    cb(null, true);
  },
});

function uploadSingleMedicineImage(req, res, next) {
  const single = memoryUpload.single('image');

  single(req, res, (err) => {
    if (err) {
      if (err instanceof ApiError) {
        next(err);
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(
            ApiError.badRequest('Image file size must not exceed 5 MB', [
              { field: 'image', code: 'FILE_TOO_LARGE' },
            ]),
          );
          return;
        }
        next(
          ApiError.badRequest('Invalid file upload request', [
            { field: 'image', code: err.code },
          ]),
        );
        return;
      }
      next(ApiError.badRequest('Unable to process uploaded image'));
      return;
    }

    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      next(
        ApiError.badRequest('An image file is required', [
          { field: 'image', code: 'IMAGE_REQUIRED' },
        ]),
      );
      return;
    }

    const detected = detectImageSignature(req.file.buffer);
    if (!detected) {
      next(
        ApiError.badRequest(
          'Invalid image file content. Upload a valid JPEG, PNG, or WebP image',
          [{ field: 'image', code: 'INVALID_IMAGE_SIGNATURE' }],
        ),
      );
      return;
    }

    req.validatedImage = {
      buffer: req.file.buffer,
      size: req.file.size,
      format: detected.format,
      mimeType: detected.mimeType,
      originalName: req.file.originalname,
    };

    next();
  });
}

module.exports = {
  MAX_IMAGE_FILE_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
  detectImageSignature,
  uploadSingleMedicineImage,
};
