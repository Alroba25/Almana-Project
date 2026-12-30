const { v2: cloudinary } = require('cloudinary');
const { ApiError } = require('../utils/ApiError');

const MEDICINE_IMAGES_FOLDER = 'smartmed-qr/medicines';
const MEDICINE_AUDIO_FOLDER = 'smartmed-qr/medicine-audio';
const CLOUD_NAME_SLUG_PATTERN = /^[a-zA-Z0-9_-]+$/;
const SAFE_PUBLIC_ID_SEGMENT_PATTERN = /^[a-zA-Z0-9/_-]+$/;
const DEFAULT_CLOUDINARY_UPLOAD_TIMEOUT_MS = 30_000;
const DEFAULT_CLOUDINARY_DELETE_TIMEOUT_MS = 15_000;

function isAllowedAssetPublicId(publicId, resourceType = 'image') {
  if (typeof publicId !== 'string') return false;
  const trimmed = publicId.trim();
  if (!trimmed || trimmed.length > 300 || trimmed.includes('..')) {
    return false;
  }
  if (!SAFE_PUBLIC_ID_SEGMENT_PATTERN.test(trimmed)) {
    return false;
  }
  const expectedPrefix =
    resourceType === 'video'
      ? `${MEDICINE_AUDIO_FOLDER}/`
      : `${MEDICINE_IMAGES_FOLDER}/`;
  return trimmed.startsWith(expectedPrefix);
}

function hasCloudinaryCredentials(config) {
  return Boolean(
    config?.CLOUDINARY_CLOUD_NAME?.trim() &&
      config?.CLOUDINARY_API_KEY?.trim() &&
      config?.CLOUDINARY_API_SECRET?.trim(),
  );
}

function isValidCloudNameSlug(cloudName) {
  return (
    typeof cloudName === 'string' &&
    CLOUD_NAME_SLUG_PATTERN.test(cloudName.trim())
  );
}

function sanitizeCloudinaryErrorReason(error, config) {
  const httpCode = Number(error?.http_code || error?.status || 0) || null;
  let rawMessage =
    typeof error?.message === 'string'
      ? error.message
      : typeof error?.error?.message === 'string'
        ? error.error.message
        : 'Unknown Cloudinary error';

  // Defensively scrub credentials from any upstream error text before logging
  for (const secret of [config?.CLOUDINARY_API_KEY, config?.CLOUDINARY_API_SECRET]) {
    const trimmed = typeof secret === 'string' ? secret.trim() : '';
    if (trimmed) {
      rawMessage = rawMessage.split(trimmed).join('[REDACTED]');
    }
  }

  let category = 'CLOUDINARY_UPLOAD_FAILED';
  if (/cloud_name\s*mismatch/i.test(rawMessage)) {
    category = 'CLOUDINARY_CLOUD_NAME_MISMATCH';
  } else if (httpCode === 401 || httpCode === 403 || /invalid\s*signature|api_key/i.test(rawMessage)) {
    category = 'CLOUDINARY_AUTH_ERROR';
  } else if (httpCode === 400) {
    category = 'CLOUDINARY_BAD_REQUEST';
  } else if (httpCode === 420 || httpCode === 429) {
    category = 'CLOUDINARY_RATE_LIMITED';
  }

  return {
    httpCode,
    category,
    safeReason: rawMessage.slice(0, 200),
  };
}

function createCloudinaryService(config, deps = {}) {
  const logger = deps.logger;
  const injectedClient = deps.cloudinaryClient || null;

  function ensureClient() {
    if (injectedClient) {
      return injectedClient;
    }

    if (!hasCloudinaryCredentials(config)) {
      throw new ApiError(503, 'Media storage service is not configured', [
        { code: 'CLOUDINARY_NOT_CONFIGURED' },
      ]);
    }

    const cloudName = config.CLOUDINARY_CLOUD_NAME.trim();
    if (!isValidCloudNameSlug(cloudName)) {
      logger?.error?.(
        {
          event: 'cloudinary.invalid_cloud_name',
          hasWhitespace: /\s/.test(cloudName),
        },
        'CLOUDINARY_CLOUD_NAME must be the Cloudinary cloud slug (letters, numbers, hyphens, underscores) with no spaces',
      );
      throw new ApiError(503, 'Media storage configuration is invalid', [
        { code: 'CLOUDINARY_INVALID_CLOUD_NAME' },
      ]);
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: config.CLOUDINARY_API_KEY.trim(),
      api_secret: config.CLOUDINARY_API_SECRET.trim(),
      secure: true,
    });

    return cloudinary;
  }

  function uploadBuffer(client, buffer, options) {
    const timeoutMs =
      Number.isFinite(deps.cloudinaryTimeoutMs) && deps.cloudinaryTimeoutMs > 0
        ? deps.cloudinaryTimeoutMs
        : DEFAULT_CLOUDINARY_UPLOAD_TIMEOUT_MS;

    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('Cloudinary upload timed out'));
      }, timeoutMs);
      timer.unref?.();

      const stream = client.uploader.upload_stream(options, (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error || !result) {
          reject(error || new Error('Cloudinary returned an empty upload result'));
          return;
        }
        resolve(result);
      });
      stream.end(buffer);
    });
  }

  return {
    isConfigured() {
      return Boolean(injectedClient) || hasCloudinaryCredentials(config);
    },

    validateConfiguration() {
      ensureClient();
    },

    async uploadMedicineImage({ buffer }) {
      const client = ensureClient();
      const startedAt = Date.now();

      try {
        const result = await uploadBuffer(client, buffer, {
          folder: MEDICINE_IMAGES_FOLDER,
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          unique_filename: true,
          overwrite: false,
        });

        if (!result.secure_url || !result.public_id) {
          throw new Error('Incomplete upload response');
        }

        logger?.info?.(
          {
            event: 'cloudinary.image_upload.completed',
            durationMs: Date.now() - startedAt,
            format: result.format || null,
          },
          'Medicine image uploaded to Cloudinary',
        );

        return {
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format || null,
          width: typeof result.width === 'number' ? result.width : null,
          height: typeof result.height === 'number' ? result.height : null,
        };
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const diag = sanitizeCloudinaryErrorReason(error, config);
        logger?.error?.(
          {
            event: 'cloudinary.image_upload.failed',
            httpCode: diag.httpCode,
            category: diag.category,
            reason: diag.safeReason,
          },
          'Failed to upload medicine image to Cloudinary',
        );

        if (
          diag.category === 'CLOUDINARY_CLOUD_NAME_MISMATCH' ||
          diag.category === 'CLOUDINARY_AUTH_ERROR'
        ) {
          throw new ApiError(503, 'Media storage credentials are invalid', [
            { code: diag.category },
          ]);
        }

        throw new ApiError(502, 'Unable to upload medicine image right now', [
          { code: diag.category },
        ]);
      }
    },

    async uploadMedicineAudio({ buffer, medicineId, language }) {
      const client = ensureClient();

      try {
        const result = await uploadBuffer(client, buffer, {
          folder: MEDICINE_AUDIO_FOLDER,
          resource_type: 'video',
          format: 'mp3',
          public_id: `${medicineId}_${language}_${Date.now()}`,
          overwrite: false,
        });

        if (!result.secure_url || !result.public_id) {
          throw new Error('Incomplete audio upload response');
        }

        return {
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format || 'mp3',
        };
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const diag = sanitizeCloudinaryErrorReason(error, config);
        logger?.error?.(
          {
            event: 'cloudinary.audio_upload.failed',
            medicineId,
            language,
            httpCode: diag.httpCode,
            category: diag.category,
            reason: diag.safeReason,
          },
          'Failed to upload medicine audio to Cloudinary',
        );

        if (
          diag.category === 'CLOUDINARY_CLOUD_NAME_MISMATCH' ||
          diag.category === 'CLOUDINARY_AUTH_ERROR'
        ) {
          throw new ApiError(503, 'Media storage credentials are invalid', [
            { code: diag.category },
          ]);
        }

        throw new ApiError(502, 'Unable to store generated audio right now', [
          { code: diag.category },
        ]);
      }
    },

    async deleteAsset({ publicId, resourceType = 'image' }) {
      if (!isAllowedAssetPublicId(publicId, resourceType)) {
        logger?.warn?.(
          {
            event: 'cloudinary.asset_delete.rejected_public_id',
            resourceType,
          },
          'Blocked Cloudinary asset deletion outside approved application folders',
        );
        return { deleted: false };
      }

      if (!this.isConfigured()) {
        return { deleted: false };
      }

      const timeoutMs =
        Number.isFinite(deps.cloudinaryDeleteTimeoutMs) &&
        deps.cloudinaryDeleteTimeoutMs > 0
          ? deps.cloudinaryDeleteTimeoutMs
          : DEFAULT_CLOUDINARY_DELETE_TIMEOUT_MS;

      try {
        const client = ensureClient();
        let timer;
        await Promise.race([
          client.uploader.destroy(publicId, {
            resource_type: resourceType,
            invalidate: true,
          }),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('Cloudinary delete timed out')),
              timeoutMs,
            );
            timer.unref?.();
          }),
        ]).finally(() => {
          if (timer) clearTimeout(timer);
        });
        return { deleted: true };
      } catch (error) {
        const diag = sanitizeCloudinaryErrorReason(error, config);
        logger?.warn?.(
          {
            event: 'cloudinary.asset_delete.failed',
            publicId,
            resourceType,
            httpCode: diag.httpCode,
            category: diag.category,
            reason: diag.safeReason,
          },
          'Failed to delete Cloudinary asset during cleanup',
        );
        return { deleted: false };
      }
    },
  };
}

module.exports = {
  MEDICINE_IMAGES_FOLDER,
  MEDICINE_AUDIO_FOLDER,
  hasCloudinaryCredentials,
  isValidCloudNameSlug,
  isAllowedAssetPublicId,
  createCloudinaryService,
};
