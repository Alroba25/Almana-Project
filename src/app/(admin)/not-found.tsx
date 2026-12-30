'use client';

import Link from 'next/link';
import { Compass, Home, Pill } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';

export default function AdminNotFound() {
  const { t } = useAdminLocale();

  return (
    <div className="py-8">
      <EmptyState
        icon={Compass}
        title={t.errors.notFoundTitle}
        description={t.errors.notFoundDescription}
        action={
          <>
            <Button asChild size="sm">
              <Link href={ROUTES.DASHBOARD}>
                <Home className="size-4" aria-hidden="true" />
                <span>{t.errors.returnToDashboard}</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={ROUTES.MEDICINES}>
                <Pill className="size-4" aria-hidden="true" />
                <span>{t.common.medicines}</span>
              </Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
