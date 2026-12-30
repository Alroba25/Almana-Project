import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { metadata as adminLayoutMetadata } from '@/app/(admin)/layout';
import { metadata as authLayoutMetadata } from '@/app/(auth)/layout';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import type { PublicMedicineResponseData } from '@/types/medicine';
import {
  buildHomepageMetadata,
  buildMedicineDescription,
  buildPublicMedicineMetadata,
  buildRootMetadata,
  DEFAULT_SITE_URL,
  getSiteUrl,
  isSuitableSocialImageUrl,
  ROOT_VIEWPORT,
} from '../seo';
import { fetchServerPublicMedicine } from '../server-medicine';
import {
  buildMedicineWebPageJsonLd,
  buildOrganizationJsonLd,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
  serializeJsonLd,
} from '../structured-data';

const SAMPLE_MEDICINE_EN: PublicMedicineResponseData = {
  id: '6b32a29d9b584d84833b1b4a',
  qrToken: 'PyY5V-_5wlSbGiFjnMy6yg',
  language: 'en',
  supportedLanguages: ['en', 'ar', 'ku', 'hi'],
  imageUrl:
    'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/panadol.jpg',
  medicine: {
    name: 'Panadol Extra',
    genericName: 'Paracetamol / Caffeine',
    description: 'Effective relief for headaches, mild pain, and fever symptoms.',
    indications: 'Headache, migraine, dental pain, and fever.',
    warnings: 'Do not exceed 8 tablets in 24 hours.',
    sideEffects: 'Rare allergic skin reactions.',
    usageInstructions: 'Take 1 to 2 tablets every 4 to 6 hours with water.',
  },
  audioUrl: null,
  audioStatus: 'ready',
  availableAudioLanguages: ['en', 'ar'],
};

const SAMPLE_MEDICINE_AR: PublicMedicineResponseData = {
  ...SAMPLE_MEDICINE_EN,
  language: 'ar',
  imageUrl: null,
  medicine: {
    name: 'بنادول إكسترا',
    genericName: 'Paracetamol / Caffeine',
    description: 'مسكن فعال للصداع والآلام الخفيفة وخافض للحرارة.',
    indications: 'الصداع وآلام الأسنان والحمى.',
    warnings: 'لا تتجاوز 8 أقراص خلال 24 ساعة.',
    sideEffects: 'تفاعلات تحسسية نادرة.',
    usageInstructions: 'تناول قرصاً إلى قرصين كل 4 إلى 6 ساعات مع الماء.',
  },
};

describe('Global Metadata, Dynamic Medicine SEO, Social Images, Robots, Sitemap & JSON-LD', () => {
  it('configures complete global metadata, viewport themeColor, Open Graph, Twitter, canonical, and icons', () => {
    const meta = buildRootMetadata(DEFAULT_SITE_URL);

    expect(meta.metadataBase?.toString()).toBe('https://almana-project.vercel.app/');
    expect(meta.applicationName).toBe('SmartMed QR');
    expect(meta.title).toEqual({
      default: 'SmartMed QR | Smart Medicine Information Platform',
      template: '%s | SmartMed QR',
    });
    expect(meta.alternates?.canonical).toBe('https://almana-project.vercel.app');

    // Open Graph completeness
    expect(meta.openGraph?.siteName).toBe('SmartMed QR');
    expect(meta.openGraph?.url).toBe('https://almana-project.vercel.app');
    expect(meta.openGraph?.locale).toBe('en_US');
    expect(meta.openGraph?.alternateLocale).toEqual(['ar_SA', 'ku_IQ', 'hi_IN']);

    const ogImages = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect(ogImages).toHaveLength(1);
    expect(ogImages[0]).toMatchObject({
      url: 'https://almana-project.vercel.app/og-image.png',
      secureUrl: 'https://almana-project.vercel.app/og-image.png',
      type: 'image/png',
      width: 1200,
      height: 630,
    });

    // Twitter large summary card
    expect(meta.twitter).toMatchObject({
      card: 'summary_large_image',
      title: 'SmartMed QR | Smart Medicine Information Platform',
    });

    // Viewport theme colors
    expect(ROOT_VIEWPORT.themeColor).toBeTruthy();

    // Homepage metadata keeps exact canonical
    const homeMeta = buildHomepageMetadata(DEFAULT_SITE_URL);
    expect(homeMeta.alternates?.canonical).toBe('https://almana-project.vercel.app');
  });

  it('builds dynamic medicine metadata in English with medicine image + branded fallback and clean canonical URL', () => {
    const meta = buildPublicMedicineMetadata({
      qrToken: SAMPLE_MEDICINE_EN.qrToken,
      medicine: SAMPLE_MEDICINE_EN,
      siteUrl: DEFAULT_SITE_URL,
    });

    expect(meta.title).toBe('Panadol Extra');
    expect(meta.description).toContain('Effective relief for headaches');
    // Must never leak MongoDB internal ID or raw QR token inside description
    expect(meta.description).not.toContain(SAMPLE_MEDICINE_EN.id);
    expect(meta.description).not.toContain(SAMPLE_MEDICINE_EN.qrToken);

    expect(meta.alternates?.canonical).toBe(
      'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg'
    );
    expect(meta.alternates?.languages).toEqual({
      en: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg?lang=en',
      ar: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg?lang=ar',
      ku: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg?lang=ku',
      hi: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg?lang=hi',
      'x-default': 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg',
    });

    const ogImages = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect(ogImages).toHaveLength(2);
    expect(ogImages[0]).toMatchObject({
      url: SAMPLE_MEDICINE_EN.imageUrl,
      secureUrl: SAMPLE_MEDICINE_EN.imageUrl,
      type: 'image/jpeg',
    });
    expect(ogImages[1]).toMatchObject({
      url: 'https://almana-project.vercel.app/og-image.png',
      width: 1200,
      height: 630,
    });
  });

  it('builds localized Arabic medicine metadata with branded OG image fallback when medicine image is absent', () => {
    const meta = buildPublicMedicineMetadata({
      qrToken: SAMPLE_MEDICINE_AR.qrToken,
      requestedLang: 'ar',
      medicine: SAMPLE_MEDICINE_AR,
      siteUrl: DEFAULT_SITE_URL,
    });

    expect(meta.title).toBe('بنادول إكسترا');
    expect(meta.description).toContain('مسكن فعال للصداع');
    expect(meta.openGraph?.locale).toBe('ar_SA');
    expect(meta.openGraph?.title).toBe('بنادول إكسترا | SmartMed QR');
    expect(meta.alternates?.canonical).toBe(
      'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg?lang=ar'
    );

    const ogImages = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect(ogImages).toHaveLength(1);
    expect(ogImages[0]).toMatchObject({
      url: 'https://almana-project.vercel.app/og-image.png',
      secureUrl: 'https://almana-project.vercel.app/og-image.png',
      width: 1200,
      height: 630,
    });

    // Empty optional fields still produce a clean, factual fallback description
    const minimalMed: PublicMedicineResponseData = {
      ...SAMPLE_MEDICINE_AR,
      medicine: {
        name: 'بنادول إكسترا',
        genericName: 'Paracetamol',
        description: '',
        indications: '',
        warnings: '',
        sideEffects: '',
        usageInstructions: '',
      },
    };
    const fallbackDesc = buildMedicineDescription(minimalMed, 'ar');
    expect(fallbackDesc).toContain('بنادول إكسترا');
    expect(fallbackDesc).toContain('SmartMed QR');
  });

  it('produces safe fallback metadata with noindex for missing medicines and rejects unsafe social image URLs', () => {
    const notFoundMeta = buildPublicMedicineMetadata({
      qrToken: 'MissingToken123456',
      requestedLang: 'ar',
      medicine: null,
      isNotFound: true,
      siteUrl: DEFAULT_SITE_URL,
    });

    expect(notFoundMeta.title).toBe('دليل الدواء للمريض');
    expect(notFoundMeta.description).not.toContain('MissingToken123456');
    expect(notFoundMeta.robots).toMatchObject({ index: false, follow: false });

    expect(isSuitableSocialImageUrl('https://res.cloudinary.com/demo/image/upload/v1/med.png')).toBe(true);
    expect(isSuitableSocialImageUrl('http://res.cloudinary.com/demo/med.png')).toBe(false);
    expect(isSuitableSocialImageUrl('https://localhost:5000/med.png')).toBe(false);
    expect(isSuitableSocialImageUrl('https://almana-project.vercel.app/brand/almana-logo.svg')).toBe(false);
    expect(isSuitableSocialImageUrl('data:image/png;base64,abc')).toBe(false);
    expect(isSuitableSocialImageUrl(null)).toBe(false);
  });

  it('excludes admin and auth routes from indexing and generates valid robots.txt and sitemap.xml', () => {
    expect(adminLayoutMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(authLayoutMetadata.robots).toMatchObject({ index: false, follow: false });

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe(`${getSiteUrl()}/sitemap.xml`);
    const rules = Array.isArray(robotsConfig.rules)
      ? robotsConfig.rules
      : [robotsConfig.rules];
    const wildcard = rules[0]!;
    expect(wildcard.allow).toEqual(['/', '/medicine/']);
    expect(wildcard.disallow).toContain('/dashboard');
    expect(wildcard.disallow).toContain('/medicines');
    expect(wildcard.disallow).toContain('/feedback');
    expect(wildcard.disallow).toContain('/login');
    expect(wildcard.disallow).toContain('/api/');

    const sitemapEntries = sitemap();
    expect(sitemapEntries).toHaveLength(1);
    expect(sitemapEntries[0]?.url).toBe(getSiteUrl());
    expect(sitemapEntries.some((e) => e.url.includes('/dashboard'))).toBe(false);
    expect(sitemapEntries.some((e) => e.url.includes('/medicines'))).toBe(false);
    expect(sitemapEntries.some((e) => e.url.includes('/login'))).toBe(false);
  });

  it('generates valid, strictly factual, XSS-safe JSON-LD schemas without invented facts', () => {
    const org = buildOrganizationJsonLd(DEFAULT_SITE_URL);
    const website = buildWebSiteJsonLd(DEFAULT_SITE_URL);
    const webApp = buildWebApplicationJsonLd(DEFAULT_SITE_URL);
    const medPage = buildMedicineWebPageJsonLd({
      medicine: SAMPLE_MEDICINE_EN,
      canonicalUrl: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg',
      description: 'Effective relief <script>alert(1)</script>',
      siteUrl: DEFAULT_SITE_URL,
    });

    for (const schema of [org, website, webApp, medPage]) {
      const serialized = serializeJsonLd(schema);
      expect(serialized).not.toContain('<script>');
      const parsed = JSON.parse(serialized) as Record<string, unknown>;
      expect(parsed['@context']).toBe('https://schema.org');
      expect(typeof parsed['@type']).toBe('string');
      // Never invent ratings, reviews, street addresses, or telephone numbers
      expect(parsed.aggregateRating).toBeUndefined();
      expect(parsed.address).toBeUndefined();
      expect(parsed.telephone).toBeUndefined();
    }

    expect(org['@type']).toBe('Organization');
    expect(website['@type']).toBe('WebSite');
    expect(webApp['@type']).toBe('WebApplication');
    expect(medPage['@type']).toBe('WebPage');
  });

  it('fetches public medicine on the server without cookies and handles 404 and timeouts gracefully', async () => {
    const okFetch = vi.fn<typeof fetch>(async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.Accept).toBe('application/json');
      expect(headers.Cookie).toBeUndefined();
      expect(headers.Authorization).toBeUndefined();
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: SAMPLE_MEDICINE_EN,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const okResult = await fetchServerPublicMedicine('PyY5V-_5wlSbGiFjnMy6yg', 'en', {
      fetchImpl: okFetch,
      env: { NEXT_PUBLIC_API_URL: 'https://almana-project.onrender.com/api/v1' },
    });
    expect(okResult.status).toBe('ok');
    expect(okResult.data?.medicine.name).toBe('Panadol Extra');

    const notFoundResult = await fetchServerPublicMedicine('MissingToken123456', 'en', {
      fetchImpl: vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ success: false, message: 'Not found' }), {
            status: 404,
            headers: { 'content-type': 'application/json' },
          })
      ),
    });
    expect(notFoundResult).toEqual({ status: 'not_found', data: null });

    const timeoutResult = await fetchServerPublicMedicine('PyY5V-_5wlSbGiFjnMy6yg', 'en', {
      timeoutMs: 10,
      fetchImpl: vi.fn<typeof fetch>((_url, init) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    });
    expect(timeoutResult).toEqual({ status: 'unavailable', data: null });
  });

  it('ships valid 1200x630 PNG og-image.png and valid ICO favicon.ico in public/', () => {
    const publicDir = path.join(process.cwd(), 'public');
    const ogBuf = fs.readFileSync(path.join(publicDir, 'og-image.png'));
    // PNG magic header
    expect(ogBuf.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    // IHDR width & height at bytes 16..24
    expect(ogBuf.readUInt32BE(16)).toBe(1200);
    expect(ogBuf.readUInt32BE(20)).toBe(630);

    const icoBuf = fs.readFileSync(path.join(publicDir, 'favicon.ico'));
    // ICO header: reserved=0, type=1, count>=1
    expect(icoBuf.readUInt16LE(0)).toBe(0);
    expect(icoBuf.readUInt16LE(2)).toBe(1);
    expect(icoBuf.readUInt16LE(4)).toBeGreaterThanOrEqual(1);
  });
});
