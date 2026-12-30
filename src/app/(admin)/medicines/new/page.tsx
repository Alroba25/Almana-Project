import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { MedicineCreateView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Add Medicine',
};

export default function NewMedicinePage() {
  return (
    <MotionWrapper>
      <MedicineCreateView />
    </MotionWrapper>
  );
}
