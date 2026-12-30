'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';

interface AdminErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

export default function AdminError({ error, reset, retry }: AdminErrorProps) {
  const { t } = useAdminLocale();

  useEffect(() => {
    console.error('[Almana] Admin route error:', error);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
    } else {
      reset();
    }
  };

  return (
    <div className="mx-auto max-w-lg py-10 space-y-4">
      <ErrorState
        title={t.errors.unexpectedTitle}
        message={t.errors.unexpectedDescription}
        onRetry={handleRetry}
        retryLabel={t.common.retry}
      />

      <div className="flex justify-center">
        <Button asChild variant="outline" size="sm">
          <Link href={ROUTES.DASHBOARD}>
            <Home className="size-4" aria-hidden="true" />
            <span>{t.errors.returnToDashboard}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
