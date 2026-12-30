import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { MedicineDetailView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Medicine Details',
};

interface MedicineDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function MedicineDetailPage({ params }: MedicineDetailPageProps) {
  const { id } = await params;

  return (
    <MotionWrapper>
      <MedicineDetailView id={id} />
    </MotionWrapper>
  );
}
