import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { MedicineQrView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Medicine QR Label',
};

interface MedicineQrPageProps {
  params: Promise<{ id: string }>;
}

export default async function MedicineQrPage({ params }: MedicineQrPageProps) {
  const { id } = await params;

  return (
    <MotionWrapper>
      <MedicineQrView id={id} />
    </MotionWrapper>
  );
}
