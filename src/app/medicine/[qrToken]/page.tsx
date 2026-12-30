import type { Metadata } from 'next';
import { JsonLd } from '@/components/common/json-ld';
import { isSupportedLanguage } from '@/constants/languages';
import { PublicMedicineView } from '@/features/medicines';
import {
  buildMedicineDescription,
  buildPublicMedicineMetadata,
  getSiteUrl,
  toAbsoluteUrl,
} from '@/lib/seo';
import { getServerPublicMedicine } from '@/lib/server-medicine';
import { buildMedicineWebPageJsonLd } from '@/lib/structured-data';

interface PublicMedicinePageProps {
  params: Promise<{ qrToken: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: PublicMedicinePageProps): Promise<Metadata> {
  const [{ qrToken }, { lang }] = await Promise.all([params, searchParams]);
  const result = await getServerPublicMedicine(qrToken, lang);

  return buildPublicMedicineMetadata({
    qrToken,
    requestedLang: lang,
    medicine: result.data,
    isNotFound: result.status === 'not_found',
  });
}

export default async function PublicMedicinePage({
  params,
  searchParams,
}: PublicMedicinePageProps) {
  const [{ qrToken }, { lang }] = await Promise.all([params, searchParams]);
  const result = await getServerPublicMedicine(qrToken, lang);
  const initialData = result.status === 'ok' ? result.data : undefined;

  const siteUrl = getSiteUrl();
  const baseCanonical = toAbsoluteUrl(
    `/medicine/${encodeURIComponent(qrToken.trim())}`,
    siteUrl
  );
  const explicitValidLang = isSupportedLanguage(lang) ? lang : undefined;
  const canonicalUrl =
    initialData &&
    explicitValidLang &&
    initialData.supportedLanguages.includes(explicitValidLang)
      ? `${baseCanonical}?lang=${explicitValidLang}`
      : baseCanonical;

  return (
    <>
      {initialData && (
        <JsonLd
          data={buildMedicineWebPageJsonLd({
            medicine: initialData,
            canonicalUrl,
            description: buildMedicineDescription(initialData, initialData.language),
            siteUrl,
          })}
        />
      )}
      <PublicMedicineView
        qrToken={qrToken}
        initialLang={initialData?.language ?? lang}
        initialData={initialData}
      />
    </>
  );
}
