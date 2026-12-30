import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { MedicinesListView } from '@/features/medicines';

export const metadata: Metadata = {
  title: 'Medicines',
};

export default function MedicinesPage() {
  return (
    <MotionWrapper>
      <MedicinesListView />
    </MotionWrapper>
  );
}
