'use client';

import { useEffect } from 'react';
import { AlertCircle, Home, RefreshCw } from 'lucide-react';
import { BrandLogo } from '@/components/common/brand-logo';
import { ROUTES } from '@/constants/routes';
import '@/styles/globals.css';

interface GlobalErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

export default function GlobalError({ error, reset, retry }: GlobalErrorProps) {
  useEffect(() => {
    console.error('[Almana] Critical global error:', error);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
    } else {
      reset();
    }
  };

  return (
    <html lang="en">
      <body className="bg-background text-foreground antialiased">
        <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
          <div className="mb-6">
            <BrandLogo theme="light" />
          </div>

          <div
            role="alert"
            className="w-full max-w-md rounded-xl border border-destructive/20 bg-card px-6 py-8 text-center shadow-[var(--shadow-clinical-lg)]"
          >
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive">
              <AlertCircle className="size-6" aria-hidden="true" />
            </div>

            <h1 className="font-[var(--font-display)] text-lg font-bold text-foreground">
              Something went wrong
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Almana encountered an unexpected issue. Please try again or return to
              the dashboard.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>Try again</span>
              </button>

              {/* Full navigation anchor is used intentionally inside global-error */}
              <a
                href={ROUTES.DASHBOARD}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/70"
              >
                <Home className="size-4" aria-hidden="true" />
                <span>Go to Dashboard</span>
              </a>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
