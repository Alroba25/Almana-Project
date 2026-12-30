import type { Metadata } from 'next';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { LoginForm } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Staff Sign In',
};

export default function LoginPage() {
  return (
    <MotionWrapper>
      <LoginForm />
    </MotionWrapper>
  );
}
