'use client';

import { useEffect } from 'react';
import { PublicShell } from '@/components/layout/public-shell';
import { ErrorState } from '@/components/common/error-state';

interface PublicMedicineErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

export default function PublicMedicineError({
  error,
  reset,
  retry,
}: PublicMedicineErrorProps) {
  useEffect(() => {
    console.error('[Almana] Patient medicine page error:', error);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
    } else {
      reset();
    }
  };

  return (
    <PublicShell>
      <ErrorState
        title="Unable to load medicine information"
        message="We could not display this medication sheet right now. Please try again."
        onRetry={handleRetry}
      />
    </PublicShell>
  );
}
