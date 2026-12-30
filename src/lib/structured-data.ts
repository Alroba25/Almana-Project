import { SUPPORTED_LANGUAGES } from '@/constants/languages';
import type { PublicMedicineResponseData } from '@/types/medicine';
import {
  DEFAULT_SITE_DESCRIPTION,
  getSiteUrl,
  ORGANIZATION_NAME,
  SITE_NAME,
  toAbsoluteUrl,
} from './seo';

export interface JsonLdObject {
  readonly '@context': 'https://schema.org';
  readonly '@type': string;
  readonly [key: string]: unknown;
}

/**
 * Organization structured data derived strictly from verified project facts.
 * Does not invent addresses, contact phone numbers, ratings, or certifications.
 */
export function buildOrganizationJsonLd(siteUrl: string = getSiteUrl()): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: ORGANIZATION_NAME,
    url: siteUrl,
    logo: toAbsoluteUrl('/brand/almana-logo.png', siteUrl),
  };
}

export function buildWebSiteJsonLd(siteUrl: string = getSiteUrl()): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: `${ORGANIZATION_NAME} ${SITE_NAME}`,
    url: siteUrl,
    description: DEFAULT_SITE_DESCRIPTION,
    inLanguage: [...SUPPORTED_LANGUAGES],
    publisher: {
      '@type': 'Organization',
      name: ORGANIZATION_NAME,
      url: siteUrl,
    },
  };
}

export function buildWebApplicationJsonLd(siteUrl: string = getSiteUrl()): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: siteUrl,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'All',
    description: DEFAULT_SITE_DESCRIPTION,
    inLanguage: [...SUPPORTED_LANGUAGES],
    publisher: {
      '@type': 'Organization',
      name: ORGANIZATION_NAME,
      url: siteUrl,
    },
  };
}

export function buildMedicineWebPageJsonLd(input: {
  readonly medicine: PublicMedicineResponseData;
  readonly canonicalUrl: string;
  readonly description: string;
  readonly siteUrl?: string;
}): JsonLdObject {
  const siteUrl = input.siteUrl ?? getSiteUrl();
  const payload: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${input.medicine.medicine.name} | ${SITE_NAME}`,
    description: input.description,
    url: input.canonicalUrl,
    inLanguage: input.medicine.language,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: siteUrl,
    },
  };

  if (input.medicine.imageUrl && /^https:\/\//i.test(input.medicine.imageUrl)) {
    payload.primaryImageOfPage = {
      '@type': 'ImageObject',
      url: input.medicine.imageUrl,
    };
  }

  return payload as JsonLdObject;
}

/**
 * Safely serializes JSON-LD for embedding inside a `<script type="application/ld+json">`
 * element, escaping characters that could prematurely break out of the script tag.
 */
export function serializeJsonLd(data: JsonLdObject | readonly JsonLdObject[]): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
