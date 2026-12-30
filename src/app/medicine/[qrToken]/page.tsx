import type { Metadata } from 'next';
import { PublicMedicineView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Patient Medicine Guide',
};

interface PublicMedicinePageProps {
  params: Promise<{ qrToken: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export default async function PublicMedicinePage({
  params,
  searchParams,
}: PublicMedicinePageProps) {
  const [{ qrToken }, { lang }] = await Promise.all([params, searchParams]);

  return <PublicMedicineView qrToken={qrToken} initialLang={lang} />;
}
