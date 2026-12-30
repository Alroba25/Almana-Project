import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { MedicineEditView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Edit Medicine',
};

interface MedicineEditPageProps {
  params: Promise<{ id: string }>;
}

export default async function MedicineEditPage({ params }: MedicineEditPageProps) {
  const { id } = await params;

  return (
    <MotionWrapper>
      <MedicineEditView id={id} />
    </MotionWrapper>
  );
}
