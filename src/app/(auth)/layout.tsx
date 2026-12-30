import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { NO_INDEX_ROBOTS } from '@/lib/seo';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function AuthGroupLayout({ children }: { children: ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
