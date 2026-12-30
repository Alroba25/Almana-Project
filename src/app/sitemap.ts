import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

/**
 * Generates sitemap.xml containing only stable, publicly indexable routes.
 * Private admin routes (/dashboard, /medicines, /feedback, /login) are strictly
 * excluded, and opaque patient QR token URLs are intentionally not auto-enumerated.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();

  return [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
