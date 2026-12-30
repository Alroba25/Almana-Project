# SmartMed QR — Backend (Hospital Presentation Demo)

Simple, clean **plain JavaScript (CommonJS)** backend for the **SmartMed QR** hospital presentation demo.

Built with Node.js, Express 5, MongoDB Atlas, Mongoose, Zod, Argon2id, JWT (HTTP-only cookie), and `qrcode`.

---

## Demo Scope

- **Admin Authentication**: Single Admin role, login, logout (immediate token revocation), current profile (`/me`), CLI provisioning (no public registration).
- **Medicine Management**: Full Admin CRUD for medicines (`POST`, `GET`, `PUT`/`PATCH`, `DELETE`) with optional Cloudinary product image upload (`smartmed-qr/medicines`).
- **Multilingual Content**: Supports exactly 4 languages — Arabic (`ar`), English (`en`), Kurdish (`ku`), and Hindi (`hi`).
- **QR Code Generation**: Automatic unique opaque QR token & public URL per medicine, plus Admin endpoint returning PNG Data URL and SVG.
- **Public Medicine Page API**: Account-free QR resolution returning medicine image URL, approved translated content, and strictly language-synchronized audio URL.
- **Automatic AI Text-to-Speech**: Automatic server-side speech synthesis via Google Gemini TTS (`gemini-3.8-flash-tts`) triggered upon pharmacist approval, stored as MP3 in Cloudinary (`smartmed-qr/medicine-audio`), with SHA-256 content-hash invalidation and retry support.
- **Basic Analytics**: Total medicines, active medicines, total scans, scans per medicine, scans by language, and recent scans.

---

## Folder Structure

```text
Backend/
├── src/
│   ├── app.js                                # Express 5 app configuration
│   ├── server.js                             # Startup (env -> MongoDB Atlas -> HTTP) & graceful shutdown
│   ├── config/
│   │   ├── cookies.js                        # HTTP-only Admin cookie options
│   │   ├── cors.js                           # Explicit CLIENT_URL CORS allowlist
│   │   ├── database.js                       # Mongoose connection + optional DNS servers + error redaction
│   │   ├── env.js                            # Zod environment validation
│   │   └── logger.js                         # Structured Pino logger with secret redaction
│   ├── models/
│   │   ├── Admin.js                          # Admin schema & safe projection
│   │   ├── Medicine.js                       # Multilingual Medicine + audioFiles + qrCode schema
│   │   └── ScanEvent.js                      # Public QR scan event schema
│   ├── middlewares/
│   │   ├── auth.middleware.js                # Protects Admin routes via HTTP-only JWT cookie
│   │   ├── error.middleware.js               # Safe centralized error handler
│   │   ├── not-found.middleware.js           # 404 handler
│   │   ├── rate-limit.middleware.js          # Global & login rate limiters
│   │   ├── request-logger.middleware.js      # Pino HTTP request logging
│   │   └── validate.middleware.js            # Express 5-safe Zod validation middleware
│   ├── controllers/
│   │   ├── admin-auth.controller.js          # Login, logout, me
│   │   ├── medicine.controller.js            # Medicine CRUD, QR retrieval & translation
│   │   ├── public-medicine.controller.js     # Public QR scan resolution & scan tracking
│   │   └── analytics.controller.js           # Dashboard summary, per-medicine & recent scans
│   ├── services/
│   │   └── translation/
│   │       ├── index.js                      # Provider resolver & per-language orchestration
│   │       ├── gemini.provider.js            # Google Gemini provider (default: gemini-3.5-flash-lite)
│   │       ├── providers/openai.provider.js  # Optional OpenAI provider alternative
│   │       ├── guardrails.js                 # Medical translation rules & dosage number check
│   │       └── errors.js                     # Sanitized translation provider errors
│   ├── validators/
│   │   ├── admin-auth.validator.js
│   │   ├── medicine.validator.js
│   │   └── public-medicine.validator.js
│   ├── routes/
│   │   ├── index.js                          # Main /api/v1 router
│   │   ├── admin-auth.routes.js
│   │   ├── medicine.routes.js
│   │   ├── analytics.routes.js
│   │   └── public-medicine.routes.js
│   ├── utils/
│   │   ├── ApiError.js
│   │   ├── asyncHandler.js
│   │   ├── jwt.js
│   │   ├── languages.js                      # SUPPORTED_LANGUAGES = ['ar', 'en', 'ku', 'hi']
│   │   ├── password.js                       # Argon2id hashing & verification
│   │   ├── qr.js                             # Opaque token + qrcode PNG/SVG helpers
│   │   └── response.js
│   └── scripts/
│       ├── sync-indexes.js                   # Non-destructive createIndexes() for all 3 models
│       └── provision-admin.js                # Interactive/env CLI to provision initial Admin
├── tests/
│   ├── helpers/in-memory-models.js
│   ├── setup.js
│   ├── api.test.js
│   ├── admin-auth.test.js
│   ├── medicine-qr-public.test.js
│   ├── analytics.test.js
│   └── database-env.test.js
├── postman/
│   ├── SmartMed-QR-Demo.postman_collection.json
│   └── SmartMed-QR-Local.postman_environment.json
├── docs/
│   ├── ARCHITECTURE.md
│   └── DATABASE.md
├── .env.example
├── .gitignore
├── package.json
├── vitest.config.mjs
└── README.md
```

---

## Setup & Running Locally

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example`, set `MONGODB_URI` and a strong 32+ character `JWT_ACCESS_SECRET` (never commit `.env`):

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

3. Ensure database indexes and provision an initial Admin (no public registration endpoint):

```bash
npm run db:sync-indexes
npm run provision:admin
```

4. Start the development server:

```bash
npm run dev
```

### Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start development server with Node's native `--watch` (`node --watch src/server.js`). |
| `npm start` | Start server (`node src/server.js`). |
| `npm test` | Run automated Vitest + Supertest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run db:sync-indexes` | Ensure declared indexes non-destructively for `Admin`, `Medicine`, and `ScanEvent`. |
| `npm run provision:admin` | Provision an Admin account via interactive hidden password prompt or env vars (`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`). |

### Windows Troubleshooting (`querySrv ECONNREFUSED`)

If Node.js on Windows fails to resolve a `mongodb+srv://` Atlas URI with `querySrv ECONNREFUSED` while MongoDB Compass connects normally, set `MONGODB_DNS_SERVERS=8.8.8.8,8.8.4.4` in your local `.env`. Leave it blank in Linux/cloud production.

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production`. |
| `PORT` | No | `5000` | HTTP server port (`1`–`65535`). |
| `API_PREFIX` | No | `/api/v1` | Versioned API prefix. |
| `CLIENT_URL` | Yes in prod | `http://localhost:3000` | Comma-separated allowed Frontend origins for CORS. |
| `PUBLIC_APP_URL` | No | First origin in `CLIENT_URL` | Base URL used when building public QR medicine links (`<PUBLIC_APP_URL>/medicine/<token>`). |
| `MONGODB_URI` | Yes | None | MongoDB Atlas or local URI (`mongodb://` or `mongodb+srv://`). |
| `MONGODB_DNS_SERVERS` | No | None | Optional comma-separated IPv4/IPv6 DNS servers applied via `dns.setServers()` before MongoDB SRV lookup. |
| `JWT_ACCESS_SECRET` | Yes | None | Secret for signing Admin JWTs (minimum 32 chars). |
| `JWT_ACCESS_EXPIRES_IN` | No | `1d` | Admin JWT expiration duration (`15m`, `8h`, `1d`, etc.). |
| `COOKIE_SECURE` | No (`true` in prod) | `true` in prod, `false` otherwise | Enables `Secure` flag and `__Secure-` cookie prefix. |
| `COOKIE_SAME_SITE` | No | `lax` | `strict`, `lax`, or `none`. |
| `LOG_LEVEL` | No | `info` (`silent` in test) | Pino log level. |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Global rate limit window (ms). |
| `RATE_LIMIT_MAX_REQUESTS` | No | `100` | Global rate limit max requests per window. |
| `TRUST_PROXY` | No | `false` | `false` or hop count `1`–`10`. |
| `TRANSLATION_PROVIDER` | No | `gemini` | Server-side medicine translation provider (`gemini` or `openai`). |
| `GEMINI_API_KEY` | For Gemini translation | None | Server-side Google Gemini API key (sent via `x-goog-api-key` header; never exposed to clients). |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Google Gemini model used for medicine translation. |
| `GEMINI_BASE_URL` | No | `https://generativelanguage.googleapis.com/v1beta` | Google Gemini REST API base URL. |
| `OPENAI_API_KEY` | For OpenAI translation | None | Optional OpenAI API key when `TRANSLATION_PROVIDER=openai`. |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model used when `TRANSLATION_PROVIDER=openai`. |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI-compatible API base URL. |
| `CLOUDINARY_CLOUD_NAME` | For media uploads & TTS storage | None | Cloudinary cloud name (server-side only). |
| `CLOUDINARY_API_KEY` | For media uploads & TTS storage | None | Cloudinary API key (server-side only). |
| `CLOUDINARY_API_SECRET` | For media uploads & TTS storage | None | Cloudinary API secret (server-side only, never exposed). |
| `TTS_PROVIDER` | No | `gemini` | Server-side automatic speech provider (`gemini`). |
| `GEMINI_TTS_API_KEY` | For automatic TTS | Falls back to `GEMINI_API_KEY` | Server-side Google Gemini API key for TTS (`x-goog-api-key`). |
| `GEMINI_TTS_MODEL` | No | `gemini-3.8-flash-tts` | Official Google Gemini TTS model identifier. |
| `GEMINI_TTS_VOICE` | No | `Kore` | Prebuilt Gemini TTS voice name. |
| `GEMINI_TTS_BASE_URL` | No | `https://generativelanguage.googleapis.com/v1beta` | Google Gemini TTS REST API base URL. |

---

## API Endpoints

All endpoints return consistent JSON envelopes (`{ success: true, message, data }` or `{ success: false, message, errors }`).

### Health
- `GET /api/v1` — Root API info.
- `GET /api/v1/health` — Service & MongoDB connection health (`200` connected, `503` degraded).

### Admin Authentication (`/api/v1/admin/auth`)
- `POST /api/v1/admin/auth/login` — Login with `{ email, password }`; sets HTTP-only cookie `smartmed_admin_token`.
- `POST /api/v1/admin/auth/logout` — Invalidates active token via `tokenVersion` and clears cookie.
- `GET /api/v1/admin/auth/me` — *(Admin Auth)* Returns safe Admin profile.

### Admin Medicines, Media & QR (`/api/v1/admin/medicines`) *(Admin Auth Required)*
- `POST /api/v1/admin/medicines/translate` — Server-side medical translation from `sourceLanguage` (`en` | `ar`) to `targetLanguages` (`ar`, `en`, `ku`, `hi`) using the configured provider (`gemini` default, `openai` optional). Always returns `needs_review` status for generated translations, checks dosage number preservation, and isolates per-language failures.
- `POST /api/v1/admin/medicines/image` — Multipart (`image`, max 5 MB, JPEG/PNG/WebP with binary signature validation) standalone upload to Cloudinary (`smartmed-qr/medicines`).
- `POST /api/v1/admin/medicines` — Create medicine (`sourceLanguage`, `supportedLanguages`, `translationStatus`, optional `image`, 4 languages `ar`, `en`, `ku`, `hi`, and auto-generated QR token/URL + `qrImageDataUrl`). Automatically schedules TTS for approved supported languages when configured.
- `GET /api/v1/admin/medicines` — List all medicines (`?search=`, `?isActive=true|false`).
- `GET /api/v1/admin/medicines/:id` — Get single medicine by ID (includes `image`, `audioMeta`, and `audioFiles`).
- `PUT /api/v1/admin/medicines/:id` & `PATCH /api/v1/admin/medicines/:id` — Update medicine (merges partial language translations and review statuses, invalidates outdated audio on content changes, and automatically generates audio for newly approved or updated approved languages).
- `POST /api/v1/admin/medicines/:id/image` & `PUT /api/v1/admin/medicines/:id/image` — Upload or replace a medicine's product image (uploads new asset first, rolls back if DB save fails, safely deletes unreferenced replaced asset).
- `DELETE /api/v1/admin/medicines/:id/image` — Remove a medicine's product image and safely delete unreferenced Cloudinary asset.
- `POST /api/v1/admin/medicines/:id/audio/:lang/retry` — Retry automatic AI speech generation for an approved supported language (`ar`, `en`, `ku`, `hi`).
- `DELETE /api/v1/admin/medicines/:id` — Delete medicine by ID and safely clean up unreferenced Cloudinary image and audio assets.
- `GET /api/v1/admin/medicines/:id/qr` — Retrieve QR token, public URL, PNG `imageDataUrl`, and `svg`.

### Admin Analytics (`/api/v1/admin/analytics`) *(Admin Auth Required)*
- `GET /api/v1/admin/analytics?limit=10` — Returns `summary` (`totalMedicines`, `activeMedicines`, `totalScans`), `scansByLanguage`, `scansPerMedicine`, and `recentScans`.

### Public Medicine Page (`/api/v1/public/medicines`) *(No Auth Required)*
- `GET /api/v1/public/medicines/:qrToken?lang=en` — Resolves active medicine by QR token, records a `ScanEvent`, and returns translated medicine info + matching `audioUrl` for `ar`, `en`, `ku`, or `hi`.

---

## Manual API Testing with Postman

Import both files from `postman/`:
- [SmartMed-QR-Demo.postman_collection.json](./postman/SmartMed-QR-Demo.postman_collection.json)
- [SmartMed-QR-Local.postman_environment.json](./postman/SmartMed-QR-Local.postman_environment.json)

1. Select the **SmartMed QR — Local** environment.
2. Fill in your locally provisioned `adminEmail` and `adminPassword` in the environment's **Current Value** column.
3. Run requests top-to-bottom (`Create Medicine` automatically saves `medicineId` and `qrToken` into collection variables for subsequent requests).
