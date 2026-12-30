const { isIP } = require('node:net');
const dotenv = require('dotenv');
const { z } = require('zod');

const DURATION_PATTERN = /^\d+[smhd]$/;
const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:']);

function emptyToUndefined(value) {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}

function parseBooleanString(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === '') return undefined;
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return value;
}

function parseTrustProxy(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === '' || normalized === 'false' || normalized === '0') {
      return false;
    }
    if (normalized === 'true') return 'PERMISSIVE_TRUE';
    if (/^\d+$/.test(normalized)) return Number.parseInt(normalized, 10);
  }
  return value;
}

function parseAllowedOrigins(rawClientUrl) {
  const entries = rawClientUrl
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  const origins = new Set();
  const invalidEntries = [];

  for (const entry of entries) {
    if (entry === '*') {
      invalidEntries.push('wildcard "*" is not permitted');
      continue;
    }

    try {
      const parsed = new URL(entry);
      const hasUnexpectedParts =
        (parsed.pathname !== '/' && parsed.pathname !== '') ||
        parsed.search !== '' ||
        parsed.hash !== '';

      if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol) || hasUnexpectedParts) {
        invalidEntries.push(entry);
        continue;
      }

      origins.add(parsed.origin);
    } catch {
      invalidEntries.push(entry);
    }
  }

  return {
    origins: Array.from(origins),
    invalidEntries,
  };
}

function parseDnsServers(rawDnsServers) {
  const rawEntries = rawDnsServers.split(',');
  const servers = new Set();

  for (const rawEntry of rawEntries) {
    const entry = rawEntry.trim();
    if (entry.length === 0 || isIP(entry) === 0) {
      return { servers: [], hasInvalidEntry: true };
    }
    servers.add(entry);
  }

  return {
    servers: Array.from(servers),
    hasInvalidEntry: servers.size === 0,
  };
}

function normalizePublicAppUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
    throw new Error('Invalid protocol');
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

const rawEnvSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(['development', 'test', 'production']).default('development'),
    ),
    PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(5000),
    ),
    API_PREFIX: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(1)
        .refine((val) => val.startsWith('/'), {
          message: 'API_PREFIX must start with "/" (for example, "/api/v1")',
        })
        .transform((val) => (val.length > 1 ? val.replace(/\/+$/, '') : val))
        .default('/api/v1'),
    ),
    CLIENT_URL: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    PUBLIC_APP_URL: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    MONGODB_URI: z
      .string({ error: 'MONGODB_URI is required' })
      .trim()
      .min(1, 'MONGODB_URI is required')
      .refine(
        (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
        {
          message: 'MONGODB_URI must start with "mongodb://" or "mongodb+srv://"',
        },
      ),
    MONGODB_DNS_SERVERS: z.preprocess(
      emptyToUndefined,
      z.string().trim().optional(),
    ),
    JWT_ACCESS_SECRET: z
      .string({ error: 'JWT_ACCESS_SECRET is required' })
      .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
    JWT_ACCESS_EXPIRES_IN: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .regex(
          DURATION_PATTERN,
          'JWT_ACCESS_EXPIRES_IN must match a duration such as 15m, 8h, or 1d',
        )
        .default('1d'),
    ),
    COOKIE_SECURE: z.preprocess(parseBooleanString, z.boolean().optional()),
    COOKIE_SAME_SITE: z.preprocess(
      emptyToUndefined,
      z.enum(['strict', 'lax', 'none']).default('lax'),
    ),
    LOG_LEVEL: z.preprocess(
      emptyToUndefined,
      z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .optional(),
    ),
    RATE_LIMIT_WINDOW_MS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    ),
    RATE_LIMIT_MAX_REQUESTS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).default(100),
    ),
    TRUST_PROXY: z.preprocess(
      parseTrustProxy,
      z
        .union([
          z.literal(false),
          z.number().int().min(1).max(10),
          z.literal('PERMISSIVE_TRUE'),
        ])
        .default(false),
    ),
    TRANSLATION_PROVIDER: z.preprocess(
      emptyToUndefined,
      z.enum(['gemini', 'openai']).default('gemini'),
    ),
    GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    GEMINI_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('gemini-3.5-flash-lite'),
    ),
    GEMINI_BASE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => {
            try {
              const parsed = new URL(val);
              return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
            } catch {
              return false;
            }
          },
          { message: 'GEMINI_BASE_URL must be a valid http or https URL' },
        )
        .default('https://generativelanguage.googleapis.com/v1beta'),
    ),
    OPENAI_API_KEY: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    OPENAI_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('gpt-4o-mini'),
    ),
    OPENAI_BASE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => {
            try {
              const parsed = new URL(val);
              return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
            } catch {
              return false;
            }
          },
          { message: 'OPENAI_BASE_URL must be a valid http or https URL' },
        )
        .default('https://api.openai.com/v1'),
    ),
    CLOUDINARY_CLOUD_NAME: z.preprocess(
      emptyToUndefined,
      z.string().trim().optional(),
    ),
    CLOUDINARY_API_KEY: z.preprocess(
      emptyToUndefined,
      z.string().trim().optional(),
    ),
    CLOUDINARY_API_SECRET: z.preprocess(
      emptyToUndefined,
      z.string().trim().optional(),
    ),
    TTS_PROVIDER: z.preprocess(
      emptyToUndefined,
      z.enum(['gemini']).default('gemini'),
    ),
    GEMINI_TTS_API_KEY: z.preprocess(
      emptyToUndefined,
      z.string().trim().optional(),
    ),
    GEMINI_TTS_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('gemini-3.8-flash-tts'),
    ),
    GEMINI_TTS_VOICE: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('Kore'),
    ),
    GEMINI_TTS_BASE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => {
            try {
              const parsed = new URL(val);
              return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
            } catch {
              return false;
            }
          },
          { message: 'GEMINI_TTS_BASE_URL must be a valid http or https URL' },
        )
        .optional(),
    ),
  })
  .superRefine((data, ctx) => {
    const effectiveClientUrl =
      data.CLIENT_URL ??
      (data.NODE_ENV === 'production' ? undefined : 'http://localhost:3000');

    if (!effectiveClientUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL is required in production',
      });
    } else {
      const { origins, invalidEntries } = parseAllowedOrigins(effectiveClientUrl);
      if (invalidEntries.length > 0 || origins.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['CLIENT_URL'],
          message:
            'CLIENT_URL must contain one or more valid http/https origins without paths or wildcards',
        });
      }
    }

    if (data.PUBLIC_APP_URL !== undefined) {
      try {
        normalizePublicAppUrl(data.PUBLIC_APP_URL);
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['PUBLIC_APP_URL'],
          message: 'PUBLIC_APP_URL must be a valid http or https URL',
        });
      }
    }

    const effectiveCookieSecure =
      data.COOKIE_SECURE ?? data.NODE_ENV === 'production';

    if (data.NODE_ENV === 'production' && !effectiveCookieSecure) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in production',
      });
    }

    if (data.COOKIE_SAME_SITE === 'none' && !effectiveCookieSecure) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is "none"',
      });
    }

    if (data.TRUST_PROXY === 'PERMISSIVE_TRUE') {
      ctx.addIssue({
        code: 'custom',
        path: ['TRUST_PROXY'],
        message:
          'TRUST_PROXY must be "false" or a specific hop count (e.g. 1) instead of permissive "true"',
      });
    }

    if (data.MONGODB_DNS_SERVERS !== undefined) {
      const { hasInvalidEntry } = parseDnsServers(data.MONGODB_DNS_SERVERS);
      if (hasInvalidEntry) {
        ctx.addIssue({
          code: 'custom',
          path: ['MONGODB_DNS_SERVERS'],
          message:
            'MONGODB_DNS_SERVERS must contain comma-separated valid IPv4 or IPv6 addresses with no empty entries',
        });
      }
    }
  });

class EnvValidationError extends Error {
  constructor(issues) {
    const formatted = issues
      .map((issue) => `  - ${issue.variable}: ${issue.message}`)
      .join('\n');
    super(`Invalid environment configuration:\n${formatted}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

function parseEnv(source) {
  const result = rawEnvSchema.safeParse(source);

  if (!result.success) {
    // Only expose variable names and rule messages — never raw secret values.
    const issues = result.error.issues.map((issue) => ({
      variable: issue.path.length > 0 ? issue.path.join('.') : 'ENVIRONMENT',
      message: issue.message,
    }));
    throw new EnvValidationError(issues);
  }

  const parsed = result.data;
  const effectiveClientUrl = parsed.CLIENT_URL ?? 'http://localhost:3000';
  const { origins } = parseAllowedOrigins(effectiveClientUrl);
  const publicAppUrl = parsed.PUBLIC_APP_URL
    ? normalizePublicAppUrl(parsed.PUBLIC_APP_URL)
    : origins[0];
  const effectiveCookieSecure =
    parsed.COOKIE_SECURE ?? parsed.NODE_ENV === 'production';
  const effectiveLogLevel =
    parsed.LOG_LEVEL ?? (parsed.NODE_ENV === 'test' ? 'silent' : 'info');
  const trustProxy =
    parsed.TRUST_PROXY === 'PERMISSIVE_TRUE' ? false : parsed.TRUST_PROXY;
  const dnsServers =
    parsed.MONGODB_DNS_SERVERS !== undefined
      ? Object.freeze(parseDnsServers(parsed.MONGODB_DNS_SERVERS).servers)
      : undefined;

  return Object.freeze({
    NODE_ENV: parsed.NODE_ENV,
    PORT: parsed.PORT,
    API_PREFIX: parsed.API_PREFIX,
    CLIENT_URL: effectiveClientUrl,
    ALLOWED_ORIGINS: Object.freeze(origins),
    PUBLIC_APP_URL: publicAppUrl,
    MONGODB_URI: parsed.MONGODB_URI,
    MONGODB_DNS_SERVERS: dnsServers,
    JWT_ACCESS_SECRET: parsed.JWT_ACCESS_SECRET,
    JWT_ACCESS_EXPIRES_IN: parsed.JWT_ACCESS_EXPIRES_IN,
    COOKIE_SECURE: effectiveCookieSecure,
    COOKIE_SAME_SITE: parsed.COOKIE_SAME_SITE,
    LOG_LEVEL: effectiveLogLevel,
    RATE_LIMIT_WINDOW_MS: parsed.RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX_REQUESTS: parsed.RATE_LIMIT_MAX_REQUESTS,
    TRUST_PROXY: trustProxy,
    TRANSLATION_PROVIDER: parsed.TRANSLATION_PROVIDER,
    GEMINI_API_KEY: parsed.GEMINI_API_KEY,
    GEMINI_MODEL: parsed.GEMINI_MODEL,
    GEMINI_BASE_URL: parsed.GEMINI_BASE_URL.replace(/\/+$/, ''),
    OPENAI_API_KEY: parsed.OPENAI_API_KEY,
    OPENAI_MODEL: parsed.OPENAI_MODEL,
    OPENAI_BASE_URL: parsed.OPENAI_BASE_URL.replace(/\/+$/, ''),
    CLOUDINARY_CLOUD_NAME: parsed.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: parsed.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: parsed.CLOUDINARY_API_SECRET,
    TTS_PROVIDER: parsed.TTS_PROVIDER,
    GEMINI_TTS_API_KEY: parsed.GEMINI_TTS_API_KEY,
    GEMINI_TTS_MODEL: parsed.GEMINI_TTS_MODEL,
    GEMINI_TTS_VOICE: parsed.GEMINI_TTS_VOICE,
    GEMINI_TTS_BASE_URL: (
      parsed.GEMINI_TTS_BASE_URL || parsed.GEMINI_BASE_URL
    ).replace(/\/+$/, ''),
  });
}

let cachedEnv = null;
let dotenvLoaded = false;

function loadEnv() {
  if (!dotenvLoaded && process.env.NODE_ENV !== 'test') {
    dotenv.config({ quiet: true });
    dotenvLoaded = true;
  }

  cachedEnv = parseEnv(process.env);
  return cachedEnv;
}

function getEnv() {
  if (!cachedEnv) {
    return loadEnv();
  }
  return cachedEnv;
}

function resetEnvCache() {
  cachedEnv = null;
}

module.exports = {
  EnvValidationError,
  parseEnv,
  loadEnv,
  getEnv,
  resetEnvCache,
};
