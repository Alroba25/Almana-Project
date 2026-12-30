import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { DashboardOverview } from '@/features/analytics';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default function DashboardPage() {
  return (
    <MotionWrapper>
      <DashboardOverview />
    </MotionWrapper>
  );
}
