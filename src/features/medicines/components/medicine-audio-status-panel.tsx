'use client';

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LANGUAGE_META, type SupportedLanguage } from '@/constants/languages';
import { useAdminLocale } from '@/context/admin-locale-context';
import { resolveAudioMetaError } from '@/lib/audio-error';
import { cn } from '@/lib/utils';
import type {
  AudioGenerationStatus,
  MedicineAudioMetaEntry,
} from '@/types/medicine';

interface MedicineAudioStatusPanelProps {
  language: SupportedLanguage;
  audioMeta?: MedicineAudioMetaEntry | null;
  fallbackAudioUrl?: string | null;
  isApproved: boolean;
  onRetry?: (lang: SupportedLanguage) => void;
  isRetrying?: boolean;
  showPreviewPlayer?: boolean;
  variant?: 'card' | 'row';
}

export function getAudioStatusBadgeVariant(
  status: AudioGenerationStatus
): 'secondary' | 'teal' | 'success' | 'warning' | 'destructive' {
  switch (status) {
    case 'ready':
      return 'success';
    case 'generating':
      return 'teal';
    case 'outdated':
      return 'warning';
    case 'failed':
      return 'destructive';
    case 'not_generated':
    default:
      return 'secondary';
  }
}

export function MedicineAudioStatusPanel({
  language,
  audioMeta,
  fallbackAudioUrl,
  isApproved,
  onRetry,
  isRetrying = false,
  showPreviewPlayer = true,
  variant = 'card',
}: MedicineAudioStatusPanelProps) {
  const { dir, locale, t } = useAdminLocale();
  const langName = t.languageNames[language];
  const langMeta = LANGUAGE_META[language];

  const status: AudioGenerationStatus =
    audioMeta?.status ?? (fallbackAudioUrl ? 'ready' : 'not_generated');
  const playableUrl =
    status === 'ready' ? (audioMeta?.url ?? fallbackAudioUrl ?? null) : null;

  const statusHint =
    status === 'failed' &&
    audioMeta?.errorCode &&
    audioMeta.errorCode !== 'AUDIO_GENERATION_FAILED'
      ? resolveAudioMetaError(audioMeta, t, locale).message
      : t.medicineForm.audioStatusHint[status];

  const canRetry =
    Boolean(onRetry) &&
    isApproved &&
    (status === 'failed' || status === 'outdated' || status === 'not_generated');

  return (
    <div
      dir={dir}
      data-testid={`audio-status-panel-${language}`}
      data-status={status}
      className={cn(
        variant === 'card'
          ? 'rounded-xl border border-border bg-muted/30 p-4'
          : 'py-4 first:pt-0 last:pb-0'
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-brand-teal-strong">
            {status === 'generating' ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : status === 'failed' ? (
              <AlertCircle className="size-4 text-destructive" aria-hidden="true" />
            ) : status === 'ready' ? (
              <CheckCircle2
                className="size-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : status === 'outdated' ? (
              <Clock
                className="size-4 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                {langName}
                {langMeta.nativeName !== langName ? ` (${langMeta.nativeName})` : ''}
              </p>
              <Badge variant={getAudioStatusBadgeVariant(status)} className="shrink-0">
                {status === 'generating' && (
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                )}
                <span>{t.medicineForm.audioStatusLabel[status]}</span>
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {statusHint}
            </p>
          </div>
        </div>

        {canRetry && onRetry && (
          <Button
            type="button"
            variant={status === 'failed' ? 'outline' : 'secondary'}
            size="sm"
            disabled={isRetrying}
            onClick={() => onRetry(language)}
            className="shrink-0 self-start sm:self-center"
          >
            {isRetrying ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>{t.medicineForm.audioRetryingButton}</span>
              </>
            ) : (
              <>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>{t.medicineForm.audioRetryButton}</span>
              </>
            )}
          </Button>
        )}
      </div>

      {showPreviewPlayer && playableUrl && (
        <div dir="ltr" className="mt-3">
          <audio controls preload="none" src={playableUrl} className="h-9 w-full">
            {t.medicines.audioUnsupported}
          </audio>
        </div>
      )}
    </div>
  );
}
