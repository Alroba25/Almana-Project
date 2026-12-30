import type { Metadata, Viewport } from 'next';
import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import type { PublicMedicineResponseData } from '@/types/medicine';

export const DEFAULT_SITE_URL = 'https://almana-project.vercel.app';
export const SITE_NAME = 'SmartMed QR';
export const ORGANIZATION_NAME = 'Almana';
export const DEFAULT_SITE_TITLE = 'SmartMed QR | Smart Medicine Information Platform';
export const TITLE_TEMPLATE = '%s | SmartMed QR';
export const DEFAULT_SITE_DESCRIPTION =
  'Access clear, multilingual medicine instructions, warnings, and audio guidance instantly by scanning a QR code. SmartMed QR makes essential medication information easier to understand.';

export const DEFAULT_OG_IMAGE_PATH = '/og-image.png';
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;
export const DEFAULT_OG_IMAGE_TYPE = 'image/png';
export const DEFAULT_OG_IMAGE_ALT =
  'SmartMed QR by Almana — Smart Multilingual Medicine Information Platform';

export const OG_LOCALE_BY_LANGUAGE: Readonly<Record<SupportedLanguage, string>> = {
  en: 'en_US',
  ar: 'ar_SA',
  ku: 'ku_IQ',
  hi: 'hi_IN',
};

const FALLBACK_PATIENT_TITLES: Readonly<Record<SupportedLanguage, string>> = {
  en: 'Patient Medicine Guide',
  ar: 'دليل الدواء للمريض',
  ku: 'ڕێنمایی دەرمان بۆ نەخۆش',
  hi: 'रोगी दवा मार्गदर्शिका',
};

const FALLBACK_MEDICINE_DESCRIPTIONS: Readonly<
  Record<SupportedLanguage, (name: string) => string>
> = {
  en: (name) =>
    `View usage instructions, important warnings, and spoken guidance for ${name} on SmartMed QR.`,
  ar: (name) =>
    `اطّلع على طريقة استخدام ${name} والتحذيرات الهامة والتوجيه الصوتي عبر SmartMed QR.`,
  ku: (name) =>
    `چۆنیەتی بەکارهێنان و ئاگادارییە گرنگەکان و ڕێنمایی دەنگی بۆ ${name} لە SmartMed QR ببینە.`,
  hi: (name) =>
    `SmartMed QR पर ${name} के उपयोग के निर्देश, महत्वपूर्ण चेतावनियाँ और ऑडियो मार्गदर्शन देखें।`,
};

const FALLBACK_GENERIC_DESCRIPTIONS: Readonly<Record<SupportedLanguage, string>> = {
  en: DEFAULT_SITE_DESCRIPTION,
  ar: 'اطّلع على إرشادات استخدام الدواء والتحذيرات والتوجيه الصوتي بعدة لغات فورًا عبر مسح رمز QR من خلال SmartMed QR.',
  ku: 'زانیاری و ڕێنمایی بەکارهێنانی دەرمان بە چەندین زمان و ڕێنمایی دەنگی لە ڕێگەی سکانکردنی کۆدی QR لە SmartMed QR ببینە.',
  hi: 'QR कोड स्कैन करके कई भाषाओं में दवा के स्पष्ट निर्देश, चेतावनियाँ और ऑडियो मार्गदर्शन तुरंत प्राप्त करें।',
};

export const INDEXABLE_ROBOTS: NonNullable<Metadata['robots']> = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    'max-image-preview': 'large',
    'max-snippet': -1,
    'max-video-preview': -1,
  },
};

export const NO_INDEX_ROBOTS: NonNullable<Metadata['robots']> = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
};

export const ROOT_VIEWPORT: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#094857' },
    { media: '(prefers-color-scheme: dark)', color: '#072D38' },
  ],
};

/**
 * Resolves the canonical public site origin.
 * Defaults to the production Vercel origin without requiring extra env vars.
 */
export function getSiteUrl(
  env: Record<string, string | undefined> = process.env
): string {
  const candidate = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
      }
    } catch {
      // Fall back to canonical production site URL
    }
  }
  return DEFAULT_SITE_URL;
}

export function toAbsoluteUrl(pathOrUrl: string, siteUrl: string = getSiteUrl()): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanBase = siteUrl.replace(/\/+$/, '');
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return cleanPath === '/' ? cleanBase : `${cleanBase}${cleanPath}`;
}

export function getDefaultOgImage(
  siteUrl: string = getSiteUrl(),
  alt: string = DEFAULT_OG_IMAGE_ALT
) {
  const url = toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, siteUrl);
  return {
    url,
    secureUrl: url,
    type: DEFAULT_OG_IMAGE_TYPE,
    width: DEFAULT_OG_IMAGE_WIDTH,
    height: DEFAULT_OG_IMAGE_HEIGHT,
    alt,
  };
}

export function buildRootMetadata(siteUrl: string = getSiteUrl()): Metadata {
  const defaultImage = getDefaultOgImage(siteUrl);

  return {
    metadataBase: new URL(siteUrl),
    applicationName: SITE_NAME,
    title: {
      default: DEFAULT_SITE_TITLE,
      template: TITLE_TEMPLATE,
    },
    description: DEFAULT_SITE_DESCRIPTION,
    alternates: {
      canonical: siteUrl,
    },
    robots: INDEXABLE_ROBOTS,
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: DEFAULT_SITE_TITLE,
      description: DEFAULT_SITE_DESCRIPTION,
      url: siteUrl,
      locale: OG_LOCALE_BY_LANGUAGE.en,
      alternateLocale: [
        OG_LOCALE_BY_LANGUAGE.ar,
        OG_LOCALE_BY_LANGUAGE.ku,
        OG_LOCALE_BY_LANGUAGE.hi,
      ],
      images: [defaultImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: DEFAULT_SITE_TITLE,
      description: DEFAULT_SITE_DESCRIPTION,
      images: [{ url: defaultImage.url, alt: defaultImage.alt }],
    },
    manifest: '/manifest.webmanifest',
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/favicon.svg', type: 'image/svg+xml' },
        { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      shortcut: '/favicon.ico',
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    formatDetection: {
      telephone: false,
      address: false,
      email: false,
    },
  };
}

export function buildHomepageMetadata(siteUrl: string = getSiteUrl()): Metadata {
  const defaultImage = getDefaultOgImage(siteUrl);

  return {
    title: {
      absolute: DEFAULT_SITE_TITLE,
    },
    description: DEFAULT_SITE_DESCRIPTION,
    alternates: {
      canonical: siteUrl,
    },
    robots: INDEXABLE_ROBOTS,
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: DEFAULT_SITE_TITLE,
      description: DEFAULT_SITE_DESCRIPTION,
      url: siteUrl,
      locale: OG_LOCALE_BY_LANGUAGE.en,
      alternateLocale: [
        OG_LOCALE_BY_LANGUAGE.ar,
        OG_LOCALE_BY_LANGUAGE.ku,
        OG_LOCALE_BY_LANGUAGE.hi,
      ],
      images: [defaultImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: DEFAULT_SITE_TITLE,
      description: DEFAULT_SITE_DESCRIPTION,
      images: [{ url: defaultImage.url, alt: defaultImage.alt }],
    },
  };
}

function sanitizeInlineText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateDescription(text: string, maxLength = 160): string {
  if (text.length <= maxLength) {
    return text;
  }
  const sliced = text.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLength * 0.6 ? lastSpace : maxLength - 1;
  return `${sliced.slice(0, cutoff).replace(/[,:;.\-–—\s]+$/, '')}…`;
}

/**
 * Generates an accurate, concise description derived solely from the medicine's
 * verified public fields. Never invents clinical claims or exposes IDs/tokens.
 */
export function buildMedicineDescription(
  data: PublicMedicineResponseData,
  lang: SupportedLanguage
): string {
  const medicine = data.medicine;
  const candidates = [
    medicine.description,
    medicine.indications,
    medicine.usageInstructions,
  ]
    .map((entry) => (typeof entry === 'string' ? sanitizeInlineText(entry) : ''))
    .filter((entry) => entry.length > 0);

  if (candidates.length > 0) {
    const primary = candidates[0]!;
    const generic = sanitizeInlineText(medicine.genericName ?? '');
    const medicineName = sanitizeInlineText(medicine.name ?? '');

    if (
      generic &&
      !primary.toLowerCase().includes(generic.toLowerCase()) &&
      !medicineName.toLowerCase().includes(generic.toLowerCase()) &&
      primary.length < 115
    ) {
      return truncateDescription(`${primary} (${generic})`);
    }

    return truncateDescription(primary);
  }

  const cleanName = sanitizeInlineText(medicine.name || medicine.genericName || SITE_NAME);
  return truncateDescription(FALLBACK_MEDICINE_DESCRIPTIONS[lang](cleanName));
}

function inferImageMimeType(urlString: string): string | undefined {
  const lower = urlString.split('?')[0]?.toLowerCase() ?? '';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return undefined;
}

/**
 * Checks whether a medicine's imageUrl is a safe, publicly accessible HTTPS
 * raster image suitable for social preview scrapers (WhatsApp, Facebook, X, etc.).
 */
export function isSuitableSocialImageUrl(
  rawUrl: string | null | undefined
): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (parsed.pathname.toLowerCase().endsWith('.svg')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface BuildPublicMedicineMetadataInput {
  readonly qrToken: string;
  readonly requestedLang?: string;
  readonly medicine: PublicMedicineResponseData | null;
  readonly isNotFound?: boolean;
  readonly siteUrl?: string;
}

export function buildPublicMedicineMetadata({
  qrToken,
  requestedLang,
  medicine,
  isNotFound = false,
  siteUrl = getSiteUrl(),
}: BuildPublicMedicineMetadataInput): Metadata {
  const cleanToken = qrToken.trim();
  const basePath = `/medicine/${encodeURIComponent(cleanToken)}`;
  const baseCanonical = toAbsoluteUrl(basePath, siteUrl);
  const explicitValidLang = isSupportedLanguage(requestedLang)
    ? requestedLang
    : undefined;

  if (!medicine) {
    const fallbackLang: SupportedLanguage = explicitValidLang ?? DEFAULT_LANGUAGE;
    const fallbackTitle = FALLBACK_PATIENT_TITLES[fallbackLang];
    const fallbackDescription = FALLBACK_GENERIC_DESCRIPTIONS[fallbackLang];
    const defaultImage = getDefaultOgImage(siteUrl);
    const fullTitle = `${fallbackTitle} | ${SITE_NAME}`;

    return {
      title: fallbackTitle,
      description: fallbackDescription,
      alternates: {
        canonical: baseCanonical,
      },
      robots: isNotFound ? NO_INDEX_ROBOTS : INDEXABLE_ROBOTS,
      openGraph: {
        type: 'website',
        siteName: SITE_NAME,
        title: fullTitle,
        description: fallbackDescription,
        url: baseCanonical,
        locale: OG_LOCALE_BY_LANGUAGE[fallbackLang],
        alternateLocale: SUPPORTED_LANGUAGES.filter((l) => l !== fallbackLang).map(
          (l) => OG_LOCALE_BY_LANGUAGE[l]
        ),
        images: [defaultImage],
      },
      twitter: {
        card: 'summary_large_image',
        title: fullTitle,
        description: fallbackDescription,
        images: [{ url: defaultImage.url, alt: defaultImage.alt }],
      },
    };
  }

  const effectiveLang: SupportedLanguage = isSupportedLanguage(medicine.language)
    ? medicine.language
    : DEFAULT_LANGUAGE;
  const supportedLanguages: SupportedLanguage[] =
    medicine.supportedLanguages && medicine.supportedLanguages.length > 0
      ? medicine.supportedLanguages.filter(isSupportedLanguage)
      : [effectiveLang];

  const cleanMedicineName =
    sanitizeInlineText(medicine.medicine.name) || FALLBACK_PATIENT_TITLES[effectiveLang];
  const fullSocialTitle = `${cleanMedicineName} | ${SITE_NAME}`;
  const description = buildMedicineDescription(medicine, effectiveLang);

  // Only include ?lang= in the canonical URL when a valid supported language was explicitly requested
  const canonicalUrl =
    explicitValidLang && supportedLanguages.includes(explicitValidLang)
      ? `${baseCanonical}?lang=${explicitValidLang}`
      : baseCanonical;

  const alternateLanguages: Record<string, string> = {};
  if (supportedLanguages.length > 1) {
    for (const lang of supportedLanguages) {
      alternateLanguages[lang] = `${baseCanonical}?lang=${lang}`;
    }
    alternateLanguages['x-default'] = baseCanonical;
  }

  const defaultBrandImage = getDefaultOgImage(
    siteUrl,
    `${cleanMedicineName} — ${SITE_NAME}`
  );
  const hasMedicineImage = isSuitableSocialImageUrl(medicine.imageUrl);
  const medicineImageType = hasMedicineImage
    ? inferImageMimeType(medicine.imageUrl)
    : undefined;

  const ogImages = hasMedicineImage
    ? [
        {
          url: medicine.imageUrl,
          secureUrl: medicine.imageUrl,
          ...(medicineImageType ? { type: medicineImageType } : {}),
          alt: `${cleanMedicineName} — ${SITE_NAME}`,
        },
        defaultBrandImage,
      ]
    : [defaultBrandImage];

  const primaryTwitterImage = hasMedicineImage
    ? { url: medicine.imageUrl, alt: `${cleanMedicineName} — ${SITE_NAME}` }
    : { url: defaultBrandImage.url, alt: defaultBrandImage.alt };

  const ogLocale = OG_LOCALE_BY_LANGUAGE[effectiveLang];
  const alternateOgLocales = supportedLanguages
    .filter((lang) => lang !== effectiveLang)
    .map((lang) => OG_LOCALE_BY_LANGUAGE[lang]);

  return {
    title: cleanMedicineName,
    description,
    alternates: {
      canonical: canonicalUrl,
      ...(Object.keys(alternateLanguages).length > 0
        ? { languages: alternateLanguages }
        : {}),
    },
    robots: INDEXABLE_ROBOTS,
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: fullSocialTitle,
      description,
      url: canonicalUrl,
      locale: ogLocale,
      ...(alternateOgLocales.length > 0 ? { alternateLocale: alternateOgLocales } : {}),
      images: ogImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: fullSocialTitle,
      description,
      images: [primaryTwitterImage],
    },
  };
}
