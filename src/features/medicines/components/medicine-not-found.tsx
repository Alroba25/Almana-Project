'use client';

import Link from 'next/link';
import { Home, Pill } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';

export function MedicineNotFoundState() {
  const { t } = useAdminLocale();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.medicines.notFoundTitle}
        backHref={ROUTES.MEDICINES}
        backLabel={t.medicines.backToMedicines}
      />

      <EmptyState
        icon={Pill}
        title={t.medicines.notFoundTitle}
        description={t.medicines.notFoundDescription}
        action={
          <>
            <Button asChild size="sm">
              <Link href={ROUTES.MEDICINES}>{t.medicines.backToMedicines}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={ROUTES.DASHBOARD}>
                <Home className="size-4" aria-hidden="true" />
                <span>{t.errors.returnToDashboard}</span>
              </Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
