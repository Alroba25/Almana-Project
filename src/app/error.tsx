'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';

interface RootErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

export default function RootError({ error, reset, retry }: RootErrorProps) {
  const { dir, t } = useAdminLocale();

  useEffect(() => {
    console.error('[Almana] Unhandled route error:', error);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
    } else {
      reset();
    }
  };

  return (
    <div
      dir={dir}
      className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12"
    >
      <div className="mb-6">
        <BrandLogo theme="light" />
      </div>

      <div className="w-full max-w-md space-y-4">
        <ErrorState
          title={t.errors.unexpectedTitle}
          message={t.errors.unexpectedDescription}
          onRetry={handleRetry}
          retryLabel={t.common.retry}
        />

        <div className="flex justify-center">
          <Button asChild variant="ghost" size="sm">
            <Link href={ROUTES.DASHBOARD}>{t.errors.returnToDashboard}</Link>
          </Button>
        </div>
      </div>

      <footer className="mt-10 text-center">
        <DeveloperCredit />
      </footer>
    </div>
  );
}
