const { PassThrough } = require('node:stream');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { getEnv, parseEnv } = require('../src/config/env');
const {
  Medicine,
  toAdminMedicine,
  toPublicMedicine,
} = require('../src/models/Medicine');
const {
  MEDICINE_AUDIO_FOLDER,
  MEDICINE_IMAGES_FOLDER,
} = require('../src/services/cloudinary.service');
const {
  DEFAULT_GEMINI_TTS_MODEL,
  createGeminiTtsProvider,
  splitScriptIntoChunks,
} = require('../src/services/tts/gemini.tts.provider');
const {
  buildApprovedMedicineSpeechScript,
  computeApprovedContentHash,
} = require('../src/services/tts/script-builder');
const {
  concatWavBuffers,
  ensureAudioContainerBuffer,
  wrapPcmAsWav,
} = require('../src/services/tts/wav-helper');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'admin@smartmedqr.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';

// Valid binary image headers for signature verification
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x00, 0x00, 0x01,
]);
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);
const VALID_WEBP_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56,
  0x50, 0x38, 0x20,
]);

function createMockCloudinaryClient() {
  let uploadCounter = 0;
  const uploads = [];
  const deletions = [];

  const client = {
    uploads,
    deletions,
    uploader: {
      upload_stream(options, cb) {
        const stream = new PassThrough();
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('end', () => {
          uploadCounter += 1;
          const buffer = Buffer.concat(chunks);
          const isAudio = options.resource_type === 'video';
          const ext = isAudio ? options.format || 'mp3' : 'webp';
          const folder = options.folder || 'smartmed-qr/misc';
          const idPart = options.public_id || `asset_${uploadCounter}`;
          const publicId = `${folder}/${idPart}`;
          const result = {
            secure_url: `https://res.cloudinary.com/demo-cloud/${options.resource_type}/upload/v1/${publicId}.${ext}`,
            public_id: publicId,
            format: ext,
            width: isAudio ? undefined : 800,
            height: isAudio ? undefined : 600,
          };
          uploads.push({ options, buffer, result });
          cb(null, result);
        });
        return stream;
      },
      async destroy(publicId, options) {
        deletions.push({ publicId, options });
        return { result: 'ok' };
      },
    },
  };

  return client;
}

function createTestConfig(overrides = {}) {
  const base = getEnv();
  return parseEnv({
    NODE_ENV: 'test',
    PORT: String(base.PORT),
    API_PREFIX: base.API_PREFIX,
    CLIENT_URL: base.CLIENT_URL,
    MONGODB_URI: base.MONGODB_URI,
    JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

async function createAuthedSession({ config, extraDeps = {} } = {}) {
  const deps = {
    ...createInMemoryDeps(),
    awaitAudioGeneration: true,
    ...extraDeps,
  };
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Hospital Admin',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const app = createApp({
    config: config || createTestConfig(),
    deps,
    authRateLimits: { loginMax: 50 },
  });

  const loginRes = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  const setCookies = loginRes.headers['set-cookie'] || [];
  const rawCookie = (Array.isArray(setCookies) ? setCookies : [setCookies]).find(
    (c) => c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
  );
  const cookieHeader = rawCookie.split(';')[0];

  return { app, deps, cookieHeader };
}

describe('Feature 1 — Medicine Image Upload with Cloudinary', () => {
  it('enforces Admin authentication on image upload, delete, and audio retry endpoints', async () => {
    const { app } = await createAuthedSession();
    const fakeId = new mongoose.Types.ObjectId().toString();

    expect(
      (
        await request(app)
          .post('/api/v1/admin/medicines/image')
          .attach('image', VALID_PNG_BUFFER, {
            filename: 'med.png',
            contentType: 'image/png',
          })
      ).status,
    ).toBe(401);

    expect(
      (
        await request(app)
          .post(`/api/v1/admin/medicines/${fakeId}/image`)
          .attach('image', VALID_PNG_BUFFER, {
            filename: 'med.png',
            contentType: 'image/png',
          })
      ).status,
    ).toBe(401);

    expect(
      (await request(app).delete(`/api/v1/admin/medicines/${fakeId}/image`))
        .status,
    ).toBe(401);

    expect(
      (
        await request(app).post(
          `/api/v1/admin/medicines/${fakeId}/audio/ar/retry`,
        )
      ).status,
    ).toBe(401);
  });

  it('uploads JPEG, PNG, and WebP images to smartmed-qr/medicines and exposes imageUrl on public API', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const { app, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient },
    });

    const created = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({
          name: 'Cefuroxime 250mg',
          genericName: 'Cefuroxime Axetil',
          description: 'Oral cephalosporin antibiotic.',
          usageInstructions: 'Take 1 tablet every 12 hours after food.',
        })
    ).body.data.medicine;

    expect(created.image).toBeNull();

    // Upload JPEG
    const jpegUpload = await request(app)
      .post(`/api/v1/admin/medicines/${created.id}/image`)
      .set('Cookie', cookieHeader)
      .attach('image', VALID_JPEG_BUFFER, {
        filename: 'box.jpg',
        contentType: 'image/jpeg',
      });

    expect(jpegUpload.status).toBe(200);
    expect(jpegUpload.body.data.image.url).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    expect(jpegUpload.body.data.image.publicId).toContain(MEDICINE_IMAGES_FOLDER);
    expect(jpegUpload.body.data.image.width).toBe(800);
    expect(jpegUpload.body.data.image.height).toBe(600);
    expect(cloudinaryClient.uploads[0].options.folder).toBe(
      MEDICINE_IMAGES_FOLDER,
    );

    // Public API returns imageUrl
    const pubRes = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=en`,
    );
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.imageUrl).toBe(jpegUpload.body.data.image.url);

    // Replace with PNG -> uploads new before deleting old
    const firstPublicId = jpegUpload.body.data.image.publicId;
    const pngReplace = await request(app)
      .put(`/api/v1/admin/medicines/${created.id}/image`)
      .set('Cookie', cookieHeader)
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'box-new.png',
        contentType: 'image/png',
      });

    expect(pngReplace.status).toBe(200);
    expect(pngReplace.body.data.image.publicId).not.toBe(firstPublicId);
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: firstPublicId,
      options: { resource_type: 'image', invalidate: true },
    });

    // Replace with WebP
    const secondPublicId = pngReplace.body.data.image.publicId;
    const webpReplace = await request(app)
      .post(`/api/v1/admin/medicines/${created.id}/image`)
      .set('Cookie', cookieHeader)
      .attach('image', VALID_WEBP_BUFFER, {
        filename: 'box-final.webp',
        contentType: 'image/webp',
      });

    expect(webpReplace.status).toBe(200);
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: secondPublicId,
      options: { resource_type: 'image', invalidate: true },
    });

    // Remove image -> clears field and deletes Cloudinary asset
    const thirdPublicId = webpReplace.body.data.image.publicId;
    const removeRes = await request(app)
      .delete(`/api/v1/admin/medicines/${created.id}/image`)
      .set('Cookie', cookieHeader);

    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.medicine.image).toBeNull();
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: thirdPublicId,
      options: { resource_type: 'image', invalidate: true },
    });

    // Public API now returns imageUrl: null
    const pubAfterRemove = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=en`,
    );
    expect(pubAfterRemove.body.data.imageUrl).toBeNull();
  });

  it('rejects invalid MIME types, spoofed binary image signatures, and oversized (>5 MB) uploads', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const { app, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient },
    });

    // Invalid MIME type
    const invalidMime = await request(app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', cookieHeader)
      .attach('image', Buffer.from('<svg></svg>'), {
        filename: 'icon.svg',
        contentType: 'image/svg+xml',
      });
    expect(invalidMime.status).toBe(400);
    expect(cloudinaryClient.uploads).toHaveLength(0);

    // Spoofed MIME type (plain text claiming image/jpeg)
    const spoofed = await request(app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', cookieHeader)
      .attach('image', Buffer.from('not-a-real-jpeg-file-at-all'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofed.status).toBe(400);
    expect(cloudinaryClient.uploads).toHaveLength(0);

    // Oversized file (> 5 MB)
    const oversized = Buffer.concat([
      VALID_PNG_BUFFER,
      Buffer.alloc(5 * 1024 * 1024 + 1024),
    ]);
    const tooBig = await request(app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', cookieHeader)
      .attach('image', oversized, {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(tooBig.status).toBe(400);
    expect(cloudinaryClient.uploads).toHaveLength(0);
  });

  it('returns 503 CLOUDINARY_NOT_CONFIGURED when Cloudinary credentials are missing', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    const res = await request(app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', cookieHeader)
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'med.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.errors?.[0]?.code).toBe('CLOUDINARY_NOT_CONFIGURED');
  });

  it('rejects CLOUDINARY_CLOUD_NAME with spaces cleanly and sanitizes Cloudinary 401 cloud_name mismatch without leaking secrets', async () => {
    const secretVal = 'super-secret-cloudinary-key-999';
    const invalidSpaceConfig = createTestConfig({
      CLOUDINARY_CLOUD_NAME: 'Pharmacy Project',
      CLOUDINARY_API_KEY: '123456789012345',
      CLOUDINARY_API_SECRET: secretVal,
    });

    const sessionInvalid = await createAuthedSession({
      config: invalidSpaceConfig,
    });

    const spaceRes = await request(sessionInvalid.app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', sessionInvalid.cookieHeader)
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'med.png',
        contentType: 'image/png',
      });

    expect(spaceRes.status).toBe(503);
    expect(spaceRes.body.success).toBe(false);
    expect(spaceRes.body.errors?.[0]?.code).toBe('CLOUDINARY_INVALID_CLOUD_NAME');
    expect(JSON.stringify(spaceRes.body)).not.toContain(secretVal);

    // Verify 401 cloud_name mismatch from SDK maps to sanitized 503 CLOUDINARY_CLOUD_NAME_MISMATCH
    const failingCloudinary = {
      uploader: {
        upload_stream(_options, cb) {
          const stream = new PassThrough();
          stream.on('data', () => {});
          stream.on('end', () => {
            cb({
              message: `cloud_name mismatch for ${secretVal}`,
              http_code: 401,
            });
          });
          return stream;
        },
        async destroy() {
          return { result: 'ok' };
        },
      },
    };

    const mismatchSession = await createAuthedSession({
      config: createTestConfig({
        CLOUDINARY_CLOUD_NAME: 'valid-slug',
        CLOUDINARY_API_KEY: '123456789012345',
        CLOUDINARY_API_SECRET: secretVal,
      }),
      extraDeps: { cloudinaryClient: failingCloudinary },
    });

    const mismatchRes = await request(mismatchSession.app)
      .post('/api/v1/admin/medicines/image')
      .set('Cookie', mismatchSession.cookieHeader)
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'med.png',
        contentType: 'image/png',
      });

    expect(mismatchRes.status).toBe(503);
    expect(mismatchRes.body.success).toBe(false);
    expect(mismatchRes.body.errors?.[0]?.code).toBe('CLOUDINARY_CLOUD_NAME_MISMATCH');
    expect(JSON.stringify(mismatchRes.body)).not.toContain(secretVal);
  });

  it('cleans up newly uploaded image if DB save fails and avoids deleting shared assets referenced by another medicine', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const { app, deps, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient },
    });

    const medA = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({ name: 'Med A', genericName: 'Gen A' })
    ).body.data.medicine;

    // Upload image to Med A
    const uploadA = await request(app)
      .post(`/api/v1/admin/medicines/${medA.id}/image`)
      .set('Cookie', cookieHeader)
      .attach('image', VALID_PNG_BUFFER, {
        filename: 'shared.png',
        contentType: 'image/png',
      });
    const sharedImage = uploadA.body.data.image;

    // Create Med B referencing the same publicId
    const medB = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({ name: 'Med B', genericName: 'Gen B', image: sharedImage })
    ).body.data.medicine;

    // Deleting Med A must NOT destroy the shared Cloudinary image
    await request(app)
      .delete(`/api/v1/admin/medicines/${medA.id}`)
      .set('Cookie', cookieHeader);
    expect(cloudinaryClient.deletions).toHaveLength(0);

    // Deleting Med B (last reference) MUST destroy it
    await request(app)
      .delete(`/api/v1/admin/medicines/${medB.id}`)
      .set('Cookie', cookieHeader);
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: sharedImage.publicId,
      options: { resource_type: 'image', invalidate: true },
    });

    // Test DB save failure rollback cleans up newly uploaded asset
    const medC = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({ name: 'Med C', genericName: 'Gen C' })
    ).body.data.medicine;

    const docC = deps.MedicineModel._records.get(medC.id);
    docC.save = async () => {
      throw new Error('Simulated DB write error');
    };

    const failedSave = await request(app)
      .post(`/api/v1/admin/medicines/${medC.id}/image`)
      .set('Cookie', cookieHeader)
      .attach('image', VALID_JPEG_BUFFER, {
        filename: 'orphan.jpg',
        contentType: 'image/jpeg',
      });

    expect(failedSave.status).toBe(500);
    const orphanUpload =
      cloudinaryClient.uploads[cloudinaryClient.uploads.length - 1].result;
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: orphanUpload.public_id,
      options: { resource_type: 'image', invalidate: true },
    });
  });
});

describe('Feature 2 & Critical Requirement — Automatic AI TTS & Language-Synchronized Audio', () => {
  it('calls official Gemini TTS API (gemini-3.8-flash-tts), wraps raw PCM in WAV headers, and never leaks API keys', async () => {
    const pcmBytes = Buffer.alloc(4800, 0x12);
    const config = createTestConfig({
      TTS_PROVIDER: 'gemini',
      GEMINI_TTS_API_KEY: 'gm-tts-super-secret-key-999',
      GEMINI_TTS_MODEL: DEFAULT_GEMINI_TTS_MODEL,
      GEMINI_TTS_VOICE: 'Kore',
    });

    const mockFetch = vi.fn(async (url, init) => {
      expect(url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent',
      );
      expect(init.headers['x-goog-api-key']).toBe('gm-tts-super-secret-key-999');
      const body = JSON.parse(init.body);
      expect(body.generationConfig.responseModalities).toEqual(['AUDIO']);
      expect(
        body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig
          .voiceName,
      ).toBe('Kore');

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'audio/L16;codec=pcm;rate=24000',
                        data: pcmBytes.toString('base64'),
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    });

    const provider = createGeminiTtsProvider(config, { fetchImpl: mockFetch });
    const synthesized = await provider.synthesize({
      language: 'ar',
      text: 'الدواء: باراسيتامول 500 ملغ',
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(synthesized.mimeType).toBe('audio/wav');
    expect(synthesized.audioBuffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(synthesized.audioBuffer.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(synthesized.audioBuffer.length).toBe(44 + pcmBytes.length);

    // WAV helper leaves an already-valid WAV untouched
    const passthrough = ensureAudioContainerBuffer(
      synthesized.audioBuffer,
      'audio/wav',
    );
    expect(passthrough.buffer.equals(synthesized.audioBuffer)).toBe(true);
  });

  it('generates independent audio ONLY for approved supported languages, avoids duplicates, and synchronizes all 4 languages publicly', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const ttsCalls = [];
    const mockTtsProvider = {
      id: 'mock-gemini-tts',
      async synthesize({ language, text }) {
        ttsCalls.push({ language, text });
        return {
          audioBuffer: Buffer.from(`RIFF....WAVE-${language}-${ttsCalls.length}`),
          mimeType: 'audio/wav',
        };
      },
    };

    const { app, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient, ttsProvider: mockTtsProvider },
    });

    // 1. Create medicine with EN source (approved) + AR/KU/HI in needs_review
    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Paracetamol 500mg',
        genericName: 'Acetaminophen',
        description: 'Pain reliever and fever reducer.',
        indications: 'Mild to moderate pain.',
        warnings: 'Do not exceed 4000mg in 24 hours.',
        sideEffects: 'Rare skin rash.',
        usageInstructions: 'Take 1 tablet every 6 hours.',
        sourceLanguage: 'en',
        supportedLanguages: ['en', 'ar', 'ku', 'hi'],
        translations: {
          en: {
            name: 'Paracetamol 500mg',
            description: 'Pain reliever and fever reducer.',
            indications: 'Mild to moderate pain.',
            warnings: 'Do not exceed 4000mg in 24 hours.',
            sideEffects: 'Rare skin rash.',
            usageInstructions: 'Take 1 tablet every 6 hours.',
          },
          ar: {
            name: 'باراسيتامول 500 ملغ',
            description: 'مسكن للألم وخافض للحرارة.',
            usageInstructions: 'تناول قرصاً واحداً كل 6 ساعات.',
            warnings: 'لا تتجاوز 4000 ملغ خلال 24 ساعة.',
          },
          ku: {
            name: 'پاراسیتامۆڵ 500mg',
            description: 'ئازارشکێن و دابەزێنەری تا.',
            usageInstructions: 'هەر 6 کاتژمێر 1 حەب بخۆ.',
            warnings: 'لە 4000mg زیاتر مەخۆ.',
          },
          hi: {
            name: 'पैरासिटामोल 500mg',
            description: 'दर्द और बुखार की दवा।',
            usageInstructions: 'हर 6 घंटे में 1 गोली लें।',
            warnings: '24 घंटे में 4000mg से अधिक न लें।',
          },
        },
      });

    expect(createRes.status).toBe(201);
    const created = createRes.body.data.medicine;

    // ONLY English (source language) generated audio; unapproved ar/ku/hi MUST NOT generate audio
    expect(ttsCalls).toHaveLength(1);
    expect(ttsCalls[0].language).toBe('en');
    expect(ttsCalls[0].text).toContain('Paracetamol 500mg');
    expect(ttsCalls[0].text).toContain('4000mg');
    expect(cloudinaryClient.uploads[0].options.folder).toBe(MEDICINE_AUDIO_FOLDER);
    expect(cloudinaryClient.uploads[0].options.resource_type).toBe('video');
    expect(cloudinaryClient.uploads[0].options.format).toBe('mp3');

    expect(created.audioMeta.en.status).toBe('ready');
    expect(created.audioMeta.en.url).toBeTruthy();
    expect(created.audioFiles.en).toBe(created.audioMeta.en.url);
    expect(created.audioMeta.ar.status).toBe('not_generated');
    expect(created.audioMeta.ku.status).toBe('not_generated');
    expect(created.audioMeta.hi.status).toBe('not_generated');

    // 2. Approve Arabic, Kurdish, and Hindi -> generates 3 independent language audio files without re-generating EN!
    const approveRes = await request(app)
      .put(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({
        translationStatus: { ar: 'approved', ku: 'approved', hi: 'approved' },
      });

    expect(approveRes.status).toBe(200);
    expect(ttsCalls).toHaveLength(4); // 1 (en) + 3 (ar, ku, hi) — NO duplicate EN call!
    expect(ttsCalls.map((c) => c.language)).toEqual(['en', 'ar', 'ku', 'hi']);
    expect(ttsCalls[1].text).toContain('باراسيتامول 500 ملغ');
    expect(ttsCalls[2].text).toContain('پاراسیتامۆڵ 500mg');
    expect(ttsCalls[3].text).toContain('पैरासिटामोल 500mg');

    const approvedMed = approveRes.body.data.medicine;
    const urlsByLang = {};
    for (const lang of ['en', 'ar', 'ku', 'hi']) {
      expect(approvedMed.audioMeta[lang].status).toBe('ready');
      expect(approvedMed.audioMeta[lang].url).toContain(`_${lang}_`);
      urlsByLang[lang] = approvedMed.audioMeta[lang].url;
    }

    // 3. Re-saving unchanged medicine avoids duplicate TTS calls completely
    await request(app)
      .patch(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({ isActive: true });
    expect(ttsCalls).toHaveLength(4);

    // 4. Verify public endpoint synchronizes exact content and exact audio URL for all 4 languages
    for (const [lang, expectedName] of [
      ['en', 'Paracetamol 500mg'],
      ['ar', 'باراسيتامول 500 ملغ'],
      ['ku', 'پاراسیتامۆڵ 500mg'],
      ['hi', 'पैरासिटामोल 500mg'],
    ]) {
      const pubRes = await request(app).get(
        `/api/v1/public/medicines/${created.qrCode.token}?lang=${lang}`,
      );
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.language).toBe(lang);
      expect(pubRes.body.data.medicine.name).toBe(expectedName);
      expect(pubRes.body.data.audioUrl).toBe(urlsByLang[lang]);
      expect(pubRes.body.data.audioStatus).toBe('ready');
      expect(pubRes.body.data.availableAudioLanguages).toEqual([
        'en',
        'ar',
        'ku',
        'hi',
      ]);
    }
  });

  it('invalidates outdated audio on text edit, prevents outdated audio from public API, regenerates on re-approval, and cleans up replaced Cloudinary audio', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const mockTtsProvider = {
      id: 'mock-gemini-tts',
      async synthesize({ language }) {
        return {
          audioBuffer: Buffer.from(`RIFF....WAVE-${language}-${Date.now()}`),
          mimeType: 'audio/wav',
        };
      },
    };

    const { app, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient, ttsProvider: mockTtsProvider },
    });

    const created = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({
          name: 'Ibuprofen 400mg',
          genericName: 'Ibuprofen',
          usageInstructions: 'Take 1 tablet after meal.',
          sourceLanguage: 'en',
          supportedLanguages: ['en', 'ar'],
          translationStatus: { en: 'approved', ar: 'approved' },
          translations: {
            en: {
              name: 'Ibuprofen 400mg',
              usageInstructions: 'Take 1 tablet after meal.',
            },
            ar: {
              name: 'إيبوبروفين 400 ملغ',
              usageInstructions: 'تناول قرصاً بعد الطعام.',
            },
          },
        })
    ).body.data.medicine;

    const oldArPublicId = created.audioMeta.ar.publicId;
    const oldArUrl = created.audioMeta.ar.url;
    expect(oldArUrl).toBeTruthy();

    // Edit Arabic text and put it back into needs_review -> MUST invalidate Arabic audio immediately!
    const editedRes = await request(app)
      .put(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({
        translationStatus: { ar: 'needs_review' },
        translations: {
          ar: {
            name: 'إيبوبروفين 400 ملغ',
            usageInstructions: 'تناول قرصاً كل 8 ساعات بعد الطعام.',
          },
        },
      });

    expect(editedRes.status).toBe(200);
    expect(editedRes.body.data.medicine.audioMeta.ar.status).toBe('outdated');
    expect(editedRes.body.data.medicine.audioMeta.ar.url).toBeNull();
    expect(editedRes.body.data.medicine.audioFiles.ar).toBeNull();

    // Even if a doc has stale ready audio in DB whose contentHash mismatches, toPublicMedicine MUST NOT serve it!
    const fakeStaleDoc = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Ibuprofen 400mg',
      genericName: 'Ibuprofen',
      sourceLanguage: 'en',
      supportedLanguages: ['en', 'ar'],
      translationStatus: { en: 'approved', ar: 'approved' },
      translations: {
        en: { name: 'Ibuprofen 400mg', usageInstructions: 'Take after meal.' },
        ar: {
          name: 'إيبوبروفين 400 ملغ',
          usageInstructions: 'UPDATED ARABIC INSTRUCTIONS',
        },
      },
      audioFiles: { en: null, ar: oldArUrl, ku: null, hi: null },
      audioMeta: {
        ar: {
          url: oldArUrl,
          publicId: oldArPublicId,
          language: 'ar',
          contentHash: 'stale-old-hash',
          status: 'ready',
        },
      },
      qrCode: { token: 'staleCheckToken', url: 'http://localhost:3000/medicine/staleCheckToken' },
      isActive: true,
    };
    const publicStale = toPublicMedicine(fakeStaleDoc, 'ar');
    expect(publicStale.language).toBe('ar');
    expect(publicStale.audioUrl).toBeNull();
    expect(publicStale.audioStatus).toBe('outdated');
    expect(publicStale.availableAudioLanguages).toEqual([]);

    // Re-approve Arabic -> regenerates new audio AND deletes old Cloudinary audio asset
    const reapproveRes = await request(app)
      .put(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({ translationStatus: { ar: 'approved' } });

    expect(reapproveRes.status).toBe(200);
    const updatedArMeta = reapproveRes.body.data.medicine.audioMeta.ar;
    expect(updatedArMeta.status).toBe('ready');
    expect(updatedArMeta.url).toBeTruthy();
    expect(updatedArMeta.publicId).not.toBe(oldArPublicId);
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: oldArPublicId,
      options: { resource_type: 'video', invalidate: true },
    });

    // Public API serves fresh Arabic audio
    const pubAr = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=ar`,
    );
    expect(pubAr.body.data.audioUrl).toBe(updatedArMeta.url);
    expect(pubAr.body.data.audioStatus).toBe('ready');

    // Deleting medicine cleans up both EN and AR Cloudinary audio assets
    const enPublicId = reapproveRes.body.data.medicine.audioMeta.en.publicId;
    const newArPublicId = updatedArMeta.publicId;
    await request(app)
      .delete(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader);
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: enPublicId,
      options: { resource_type: 'video', invalidate: true },
    });
    expect(cloudinaryClient.deletions).toContainEqual({
      publicId: newArPublicId,
      options: { resource_type: 'video', invalidate: true },
    });
  });

  it('preserves approved text on TTS failure, never cross-plays another language publicly, and succeeds on Admin retry', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    let failKurdish = true;
    const mockTtsProvider = {
      id: 'mock-gemini-tts',
      async synthesize({ language }) {
        if (language === 'ku' && failKurdish) {
          throw new Error('Temporary TTS failure');
        }
        return {
          audioBuffer: Buffer.from(`RIFF....WAVE-${language}`),
          mimeType: 'audio/wav',
        };
      },
    };

    const { app, cookieHeader } = await createAuthedSession({
      extraDeps: { cloudinaryClient, ttsProvider: mockTtsProvider },
    });

    const created = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({
          name: 'Azithromycin 500mg',
          genericName: 'Azithromycin',
          usageInstructions: 'Take 1 tablet once daily for 3 days.',
          sourceLanguage: 'en',
          supportedLanguages: ['en', 'ku', 'hi'],
          translationStatus: { en: 'approved', ku: 'approved', hi: 'needs_review' },
          translations: {
            en: {
              name: 'Azithromycin 500mg',
              usageInstructions: 'Take 1 tablet once daily for 3 days.',
            },
            ku: {
              name: 'ئەزیترۆمایسین 500mg',
              usageInstructions: 'ڕۆژانە 1 حەب بۆ ماوەی 3 ڕۆژ.',
            },
            hi: {
              name: 'एज़िथ्रोमाइसिन 500mg',
              usageInstructions: '3 दिनों तक रोज़ 1 गोली लें।',
            },
          },
        })
    ).body.data.medicine;

    // EN succeeded, KU failed while preserving approved text, HI unapproved (not generated)
    expect(created.audioMeta.en.status).toBe('ready');
    expect(created.audioMeta.ku.status).toBe('failed');
    expect(created.translations.ku.name).toBe('ئەزیترۆمایسین 500mg');
    expect(created.translationStatus.ku).toBe('approved');
    expect(created.audioMeta.hi.status).toBe('not_generated');

    // Public Kurdish view shows approved Kurdish text with audioUrl: null — NEVER English audio!
    const pubKuFailed = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=ku`,
    );
    expect(pubKuFailed.status).toBe(200);
    expect(pubKuFailed.body.data.language).toBe('ku');
    expect(pubKuFailed.body.data.medicine.name).toBe('ئەزیترۆمایسین 500mg');
    expect(pubKuFailed.body.data.audioUrl).toBeNull();
    expect(pubKuFailed.body.data.audioStatus).toBe('failed');
    expect(pubKuFailed.body.data.availableAudioLanguages).toEqual(['en']);

    // Retry for unapproved language HI rejected with 400
    const retryUnapproved = await request(app)
      .post(`/api/v1/admin/medicines/${created.id}/audio/hi/retry`)
      .set('Cookie', cookieHeader);
    expect(retryUnapproved.status).toBe(400);

    // Retry for failed approved language KU succeeds once provider recovers
    failKurdish = false;
    const retryKu = await request(app)
      .post(`/api/v1/admin/medicines/${created.id}/audio/ku/retry`)
      .set('Cookie', cookieHeader);

    expect(retryKu.status).toBe(200);
    expect(retryKu.body.data.medicine.audioMeta.ku.status).toBe('ready');
    expect(retryKu.body.data.medicine.audioMeta.ku.url).toContain('_ku_');

    // Public Kurdish view now returns Kurdish audio URL
    const pubKuReady = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=ku`,
    );
    expect(pubKuReady.body.data.audioUrl).toBe(
      retryKu.body.data.medicine.audioMeta.ku.url,
    );
    expect(pubKuReady.body.data.audioStatus).toBe('ready');
    expect(pubKuReady.body.data.availableAudioLanguages).toEqual(['en', 'ku']);
  });

  it('keeps legacy medicines without image or audioMeta backward compatible and validates Mongoose schema', async () => {
    const validDoc = new Medicine({
      name: 'Legacy Med',
      genericName: 'Legacy Generic',
      qrCode: {
        token: 'legacy-token-schema-1',
        url: 'http://localhost:3000/medicine/legacy-token-schema-1',
      },
    });
    await expect(validDoc.validate()).resolves.toBeUndefined();

    const legacyRaw = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Legacy Aspirin 81mg',
      genericName: 'Aspirin',
      description: 'Low-dose aspirin.',
      translations: {
        en: { name: 'Legacy Aspirin 81mg', description: 'Low-dose aspirin.' },
        ar: { name: 'أسبرين 81 ملغ', description: 'أسبرين بجرعة منخفضة.' },
      },
      audioFiles: {
        en: 'https://cdn.example/aspirin-en.mp3',
        ar: null,
        ku: null,
        hi: null,
      },
      qrCode: {
        token: 'legacy-compat-token',
        url: 'http://localhost:3000/medicine/legacy-compat-token',
      },
      isActive: true,
    };

    const adminView = toAdminMedicine(legacyRaw);
    expect(adminView.image).toBeNull();
    expect(adminView.audioFiles.en).toBe('https://cdn.example/aspirin-en.mp3');
    expect(adminView.audioMeta.en.status).toBe('ready');
    expect(adminView.audioMeta.ar.status).toBe('not_generated');

    const pubEn = toPublicMedicine(legacyRaw, 'en');
    expect(pubEn.imageUrl).toBeNull();
    expect(pubEn.audioUrl).toBe('https://cdn.example/aspirin-en.mp3');
    expect(pubEn.audioStatus).toBe('ready');

    // Arabic has NO audio in legacy record -> MUST NOT fall back to English audio!
    const pubAr = toPublicMedicine(legacyRaw, 'ar');
    expect(pubAr.language).toBe('ar');
    expect(pubAr.audioUrl).toBeNull();
    expect(pubAr.audioStatus).toBe('not_generated');

    // Script builder builds clean verbatim text without cross-language fallback
    expect(buildApprovedMedicineSpeechScript(legacyRaw, 'ar')).toContain(
      'أسبرين 81 ملغ',
    );
    expect(computeApprovedContentHash(legacyRaw, 'en')).not.toBe(
      computeApprovedContentHash(legacyRaw, 'ar'),
    );
  });

  it('logs exact failure stage (tts_generation vs cloudinary_upload) and classifies daily quota exhaustion without hanging', async () => {
    const warnLogs = [];
    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn((meta, msg) => warnLogs.push({ meta, msg })),
      error: vi.fn(),
    };

    const quotaFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      async json() {
        return {
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message:
              'Generate content requests per day limit exceeded. Please retry in 11h30m0s.',
          },
        };
      },
    }));

    const cloudinaryClient = createMockCloudinaryClient();
    const config = createTestConfig({
      GEMINI_TTS_API_KEY: 'tts-secret-key-do-not-leak',
      GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts',
    });

    const { app, cookieHeader } = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: quotaFetch,
        ttsMaxRetries: 2,
        logger: mockLogger,
      },
    });

    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin',
        usageInstructions: 'Take 1 capsule every 8 hours.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.medicine.audioMeta.en.status).toBe('failed');
    // Daily quota exhaustion must NOT retry needlessly
    expect(quotaFetch).toHaveBeenCalledTimes(1);

    const failureLog = warnLogs.find(
      (entry) => entry.meta?.event === 'medicine.audio_generation.failed',
    );
    expect(failureLog).toBeTruthy();
    expect(failureLog.meta.stage).toBe('tts_generation');
    expect(failureLog.meta.reasonCode).toBe('TTS_QUOTA_EXHAUSTED');
    expect(JSON.stringify(warnLogs)).not.toContain('tts-secret-key-do-not-leak');
  });

  it('automatically falls back to the next Gemini TTS model when primary model hits 429 quota exhaustion', async () => {
    const calledUrls = [];
    const fallbackFetch = vi.fn(async (url) => {
      calledUrls.push(url);
      if (url.includes('gemini-3.8-flash-tts')) {
        return {
          ok: false,
          status: 429,
          async json() {
            return {
              error: {
                code: 429,
                status: 'RESOURCE_EXHAUSTED',
                message: 'Generate content requests per day limit exceeded. Please retry in 11h.',
              },
            };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'audio/wav',
                        data: Buffer.from('RIFF....WAVE-FALLBACK-AUDIO').toString('base64'),
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    });

    const cloudinaryClient = createMockCloudinaryClient();
    const config = createTestConfig({
      GEMINI_TTS_API_KEY: 'tts-fallback-test-key',
      GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts',
    });

    const { app, cookieHeader } = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: fallbackFetch,
        ttsMaxRetries: 0,
        ttsFallbackModels: ['gemini-3.8-flash-lite-tts'],
      },
    });

    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Kerella Lotion',
        genericName: 'Salicylic Acid',
        usageInstructions: 'Apply twice daily.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.medicine.audioMeta.en.status).toBe('ready');
    expect(calledUrls.some((u) => u.includes('gemini-3.8-flash-tts'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('gemini-3.8-flash-lite-tts'))).toBe(true);
  });

  it('chunks long scripts (>900 chars) cleanly and concatenates multi-part WAV buffers seamlessly', async () => {
    const longText = [
      'Section 1: ' + 'A'.repeat(450),
      'Section 2: ' + 'B'.repeat(450),
      'Section 3: ' + 'C'.repeat(450),
    ].join('\n\n');

    const chunks = splitScriptIntoChunks(longText, 900);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.length <= 900)).toBe(true);

    const wav1 = wrapPcmAsWav(Buffer.alloc(4800, 0x01));
    const wav2 = wrapPcmAsWav(Buffer.alloc(4800, 0x02));
    const stitched = concatWavBuffers([wav1, wav2], 100);
    expect(stitched.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(stitched.subarray(8, 12).toString('ascii')).toBe('WAVE');
    // 44 header + 4800 + 4800 + 100ms silence (4800 bytes at 24kHz 16-bit mono)
    expect(stitched.length).toBe(44 + 4800 + 4800 + 4800);
  });

  it('sends only clean medicine narration text to Gemini TTS without prepending spoken meta directives', async () => {
    const sentPayloads = [];
    const mockFetch = vi.fn(async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      const pcm = Buffer.alloc(1600, 0x05);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'audio/L16;codec=pcm;rate=24000',
                        data: pcm.toString('base64'),
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    });

    const provider = createGeminiTtsProvider(
      createTestConfig({ GEMINI_TTS_API_KEY: 'test-tts-key' }),
      { fetchImpl: mockFetch, maxRetries: 0, fallbackModels: [] },
    );

    const arScript =
      'الدواء: أموكسيسيلين 500 ملغ\n\nنبذة عن الدواء: مضاد حيوي واسع الطيف.\n\nطريقة الاستخدام: كبسولة كل 8 ساعات.';
    await provider.synthesize({ language: 'ar', text: arScript });

    expect(sentPayloads).toHaveLength(1);
    const sentText = sentPayloads[0].contents[0].parts[0].text;
    expect(sentText).toBe(arScript);
    expect(sentText).not.toContain('اقرأ إرشادات');
    expect(sentText).not.toContain('Read the following');
  });

  it('persists sanitized AUDIO_QUOTA_EXHAUSTED metadata without leaking provider names and distinguishes temporary 429/503 errors', async () => {
    const cloudinaryClient = createMockCloudinaryClient();
    const config = createTestConfig({
      GEMINI_TTS_API_KEY: 'tts-quota-secret-key',
      GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts',
    });

    // Case 1: Quota exhaustion WITHOUT explicit retryDelay -> AUDIO_QUOTA_EXHAUSTED + retryAfter: null
    const quotaNoResetFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      async json() {
        return {
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'You exceeded your current quota, please check your plan and billing details.',
            details: [
              {
                '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }],
              },
            ],
          },
        };
      },
    }));

    const session1 = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: quotaNoResetFetch,
        ttsMaxRetries: 2,
        ttsFallbackModels: [],
      },
    });

    const med1Res = await request(session1.app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', session1.cookieHeader)
      .send({
        name: 'Ibuprofen 400mg',
        genericName: 'Ibuprofen',
        usageInstructions: 'Take 1 tablet after food.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    expect(med1Res.status).toBe(201);
    const meta1 = med1Res.body.data.medicine.audioMeta.en;
    expect(meta1.status).toBe('failed');
    expect(meta1.errorCode).toBe('AUDIO_QUOTA_EXHAUSTED');
    expect(meta1.retryAfter).toBeNull();
    expect(quotaNoResetFetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(med1Res.body)).not.toMatch(/gemini|google|RESOURCE_EXHAUSTED|tts-quota-secret-key/i);

    // Public response must never expose internal audio errorCode or retryAfter
    const pubRes = await request(session1.app).get(
      `/api/v1/public/medicines/${med1Res.body.data.medicine.qrCode.token}?lang=en`,
    );
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.audioStatus).toBe('failed');
    expect(pubRes.body.data.errorCode).toBeUndefined();
    expect(pubRes.body.data.retryAfter).toBeUndefined();

    // Case 2: Quota exhaustion WITH explicit RetryInfo retryDelay -> preserves accurate retryAfter timestamp
    const quotaWithResetFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      async json() {
        return {
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Daily quota reached',
            details: [{ retryDelay: '14400s' }],
          },
        };
      },
    }));

    const session2 = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: quotaWithResetFetch,
        ttsMaxRetries: 0,
        ttsFallbackModels: [],
      },
    });

    const med2Res = await request(session2.app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', session2.cookieHeader)
      .send({
        name: 'Cetirizine 10mg',
        genericName: 'Cetirizine',
        usageInstructions: 'Take 1 tablet at bedtime.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    const meta2 = med2Res.body.data.medicine.audioMeta.en;
    expect(meta2.status).toBe('failed');
    expect(meta2.errorCode).toBe('AUDIO_QUOTA_EXHAUSTED');
    expect(meta2.retryAfter).toBeTruthy();
    const diffHours = (Date.parse(meta2.retryAfter) - Date.now()) / 3_600_000;
    expect(diffHours).toBeGreaterThan(3.9);
    expect(diffHours).toBeLessThan(4.1);

    // Case 3: Short temporary 429 burst -> AUDIO_RATE_LIMITED (NOT AUDIO_QUOTA_EXHAUSTED)
    const burst429Fetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      async json() {
        return {
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Too many requests per minute',
            details: [{ retryDelay: '2s' }],
          },
        };
      },
    }));

    const session3 = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: burst429Fetch,
        ttsMaxRetries: 0,
        ttsFallbackModels: [],
      },
    });

    const med3Res = await request(session3.app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', session3.cookieHeader)
      .send({
        name: 'Omeprazole 20mg',
        genericName: 'Omeprazole',
        usageInstructions: 'Take 1 capsule before breakfast.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    expect(med3Res.body.data.medicine.audioMeta.en.errorCode).toBe('AUDIO_RATE_LIMITED');

    // Case 4: Temporary 503 overload -> AUDIO_SERVICE_UNAVAILABLE
    const overload503Fetch = vi.fn(async () => ({
      ok: false,
      status: 503,
      async json() {
        return {
          error: { code: 503, status: 'UNAVAILABLE', message: 'Service temporarily overloaded' },
        };
      },
    }));

    const session4 = await createAuthedSession({
      config,
      extraDeps: {
        cloudinaryClient,
        ttsFetchImpl: overload503Fetch,
        ttsMaxRetries: 0,
        ttsFallbackModels: [],
      },
    });

    const med4Res = await request(session4.app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', session4.cookieHeader)
      .send({
        name: 'Loratadine 10mg',
        genericName: 'Loratadine',
        usageInstructions: 'Take 1 tablet once daily.',
        sourceLanguage: 'en',
        supportedLanguages: ['en'],
      });

    expect(med4Res.body.data.medicine.audioMeta.en.errorCode).toBe('AUDIO_SERVICE_UNAVAILABLE');
  });
});
