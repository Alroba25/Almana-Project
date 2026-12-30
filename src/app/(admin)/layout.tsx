import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/layout/admin-shell';
import { NO_INDEX_ROBOTS } from '@/lib/seo';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function AdminGroupLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
