'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminLocale } from '@/context/admin-locale-context';
import { getUserFriendlyErrorMessage } from '@/lib/api-error';
import type { ApiErrorShape } from '@/types/api';
import { cn } from '@/lib/utils';

interface ErrorStateProps {
  error?: Partial<ApiErrorShape> | Error | unknown;
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  error,
  title,
  message,
  onRetry,
  retryLabel,
  compact = false,
  className,
}: ErrorStateProps) {
  const { t } = useAdminLocale();
  const resolvedTitle = title ?? t.errors.unableToLoad;
  const resolvedRetry = retryLabel ?? t.common.retry;
  const resolvedMessage =
    message ??
    (error
      ? getUserFriendlyErrorMessage(error, t.errors.genericFallback)
      : t.errors.genericFallback);

  if (compact) {
    return (
      <div
        role="alert"
        className={cn(
          'flex items-start justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm',
          className
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">{resolvedTitle}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{resolvedMessage}</p>
          </div>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
            {resolvedRetry}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-destructive/20 bg-card px-6 py-10 text-center shadow-[var(--shadow-clinical)]',
        className
      )}
    >
      <div className="mb-3.5 flex size-11 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive">
        <AlertCircle className="size-5" aria-hidden="true" />
      </div>
      <h2 className="font-[var(--font-display)] text-base font-semibold text-foreground">
        {resolvedTitle}
      </h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        {resolvedMessage}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-5">
          <RefreshCw className="size-3.5" aria-hidden="true" />
          <span>{resolvedRetry}</span>
        </Button>
      )}
    </div>
  );
}
