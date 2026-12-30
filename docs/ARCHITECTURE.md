# SmartMed QR — Demo Backend Architecture

Clean, simple layered Express 5 architecture written in **plain JavaScript (CommonJS)** for the SmartMed QR hospital presentation demo.

---

## 1. Architectural Style

- **Simple Layered Express API**: Separated into `config/`, `models/`, `validators/`, `middlewares/`, `services/`, `controllers/`, `routes/`, `utils/`, and `scripts/`.
- **Zero TypeScript / Zero Build Step**: Runs directly on Node.js (`>=20`, verified on Node 24 LTS) with `node --watch src/server.js` for development and `node src/server.js` for execution.
- **Three Core Collections Only**: `admins`, `medicines`, and `scanEvents` (see [`docs/DATABASE.md`](./DATABASE.md)).

---

## 2. Request Flow

```text
HTTP Request
  -> Helmet (security headers)
  -> Pino HTTP Request Logger (X-Request-Id + structured logs, query stripped)
  -> CORS (explicit CLIENT_URL origin allowlist, credentials: true)
  -> Global Rate Limiter
  -> Express JSON / URL-Encoded (100kb limit) + Cookie Parser
  -> /api/v1 Router
       ├── /health               (public DB readiness)
       ├── /admin/auth           (login rate-limited, logout, protected /me)
       ├── /admin/medicines      (protected CRUD, QR generation & server-side translation)
       ├── /admin/analytics      (protected dashboard stats & recent scans)
       └── /public/medicines     (public QR token resolution + multilingual + audio + scan event)
  -> 404 Not Found Middleware
  -> Centralized Error Middleware (ApiError, Zod, Mongoose, production stack masking)
```

---

## 3. Essential Security Baseline

- **Admin Auth**: Argon2id password hashing, HS256-pinned JWT in an `httpOnly` cookie scoped to `/api/v1/admin`, `tokenVersion` check for immediate logout invalidation, login rate limiting, and CLI-only Admin provisioning (no public registration).
- **Public vs. Admin Separation**: All Admin endpoints live under `/api/v1/admin/*` behind `createRequireAdminAuth`; public patient scans live under `/api/v1/public/medicines/:qrToken` and return sanitized patient-facing DTOs only.
- **Opaque QR Tokens**: Generated with `crypto.randomBytes(16).toString('base64url')` so URLs never expose MongoDB `ObjectId`s or sensitive metadata.
- **Validation & Redaction**: All inputs validated with Zod (`ar`, `en`, `ku`, `hi` language allowlist and safe `http(s)` or `/` audio URLs); Pino redacts passwords, tokens, cookies, API keys, and authorization headers; `database.js` redacts MongoDB URIs and SRV/Atlas hostnames.
- **Medical Translation Safety**: Server-side translation (`src/services/translation/`) defaults to Google Gemini (`gemini-3.5-flash-lite`, passing `GEMINI_API_KEY` via `x-goog-api-key`) with OpenAI as an optional alternative. Generated translations always start with `needs_review`, run dosage-number preservation checks, isolate per-language errors, and never expose provider keys to clients.
- **Cloudinary Media & Automatic Gemini TTS**: Authenticated image uploads (`src/middlewares/upload.middleware.js`, `src/services/cloudinary.service.js`) enforce 5 MB max size, MIME allowlist, and magic-byte signature validation before storing in `smartmed-qr/medicines`. Automatic AI speech generation (`src/services/tts/`, defaulting to `gemini-3.8-flash-tts`) runs only for supported, approved languages, uploads MP3 assets to Cloudinary `smartmed-qr/medicine-audio` (`resource_type: 'video'`), tracks SHA-256 `contentHash` to prevent duplicate generation and block outdated audio from public responses, and cleans up replaced/deleted assets safely.

---

## 4. Startup & Graceful Shutdown (`src/server.js`)

1. Load and validate `.env` with Zod (`loadEnv()`).
2. Configure optional `MONGODB_DNS_SERVERS` via `dns.setServers()` and connect to MongoDB Atlas (`connectDatabase()`).
3. Pre-warm the dummy Argon2id hash (`warmDummyPasswordHash()`).
4. Start the HTTP server **only after** MongoDB connects.
5. Handle `SIGINT` and `SIGTERM` by closing the HTTP listener and cleanly closing the MongoDB connection before exiting.
