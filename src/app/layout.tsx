import type { Metadata, Viewport } from 'next';
import {
  IBM_Plex_Sans_Arabic,
  Inter,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/common/app-providers';
import {
  ADMIN_LOCALE_COOKIE_NAME,
  DEFAULT_ADMIN_LOCALE,
  getAdminDirection,
  isAdminLocale,
} from '@/i18n';
import { buildRootMetadata, ROOT_VIEWPORT } from '@/lib/seo';
import '@/styles/globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-arabic',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = buildRootMetadata();
export const viewport: Viewport = ROOT_VIEWPORT;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(ADMIN_LOCALE_COOKIE_NAME)?.value;
  const initialLocale = isAdminLocale(rawLocale) ? rawLocale : DEFAULT_ADMIN_LOCALE;
  const initialDir = getAdminDirection(initialLocale);

  return (
    <html
      lang={initialLocale}
      dir={initialDir}
      suppressHydrationWarning
      className={`${inter.variable} ${plusJakartaSans.variable} ${ibmPlexArabic.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning>
        <AppProviders initialLocale={initialLocale}>{children}</AppProviders>
      </body>
    </html>
  );
}
