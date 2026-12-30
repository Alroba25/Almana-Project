'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Globe,
  Info,
  Loader2,
  Pill,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { PublicShell } from '@/components/layout/public-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  LANGUAGE_META,
  PATIENT_UI_STRINGS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import type { PublicMedicineResponseData } from '@/types/medicine';
import { usePublicMedicine } from '../hooks/use-medicines';
import { MedicineAudioPlayer } from './medicine-audio-player';
import { PatientFeedbackSection } from './patient-feedback-section';

interface PublicMedicineViewProps {
  qrToken: string;
  initialLang?: string;
  initialData?: PublicMedicineResponseData;
}

export function PublicMedicineView({
  qrToken,
  initialLang,
  initialData,
}: PublicMedicineViewProps) {
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(
    isSupportedLanguage(initialLang) ? initialLang : DEFAULT_LANGUAGE
  );
  const [knownSupportedLanguages, setKnownSupportedLanguages] = useState<
    SupportedLanguage[] | null
  >(
    initialData?.supportedLanguages && initialData.supportedLanguages.length > 0
      ? initialData.supportedLanguages
      : null
  );

  const medicineQuery = usePublicMedicine(qrToken, selectedLang, initialData);

  const resolvedSupportedLanguages =
    medicineQuery.data?.supportedLanguages &&
    medicineQuery.data.supportedLanguages.length > 0
      ? medicineQuery.data.supportedLanguages
      : null;

  if (
    resolvedSupportedLanguages &&
    (knownSupportedLanguages === null ||
      resolvedSupportedLanguages.join(',') !== knownSupportedLanguages.join(','))
  ) {
    setKnownSupportedLanguages(resolvedSupportedLanguages);
  }

  const availableLanguages =
    resolvedSupportedLanguages ?? knownSupportedLanguages ?? SUPPORTED_LANGUAGES;

  const activeLang: SupportedLanguage =
    medicineQuery.data?.language ?? selectedLang;
  const meta = LANGUAGE_META[activeLang];
  const strings = PATIENT_UI_STRINGS[activeLang];
  const isRtl = activeLang === 'ar' || activeLang === 'ku';

  const isNotFound =
    medicineQuery.isError &&
    isApiError(medicineQuery.error) &&
    (medicineQuery.error.status === 404 || medicineQuery.error.status === 400);

  const data = medicineQuery.data;
  const audioStatus = data?.audioStatus;
  const isAudioReadyForActiveLang = Boolean(
    data &&
      data.audioUrl &&
      audioStatus !== 'generating' &&
      audioStatus !== 'outdated' &&
      audioStatus !== 'failed' &&
      audioStatus !== 'not_generated'
  );

  return (
    <PublicShell
      dir={isRtl ? 'rtl' : 'ltr'}
      badgeLabel={strings.guideBadge}
      disclaimer={strings.disclaimer}
    >
      <div className="space-y-5">
        {/* Language Selector Bar — Strictly Supported & Approved Languages */}
        <section
          aria-label={strings.selectLanguage}
          className="rounded-2xl border border-border bg-card p-3.5 shadow-[var(--shadow-clinical)]"
        >
          <div className="mb-2.5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Globe className="size-3.5 text-brand-teal-strong" aria-hidden="true" />
            <span>{strings.selectLanguage}</span>
          </div>

          <div
            role="radiogroup"
            aria-label={strings.selectLanguage}
            className={cn(
              'grid gap-2',
              availableLanguages.length <= 2
                ? 'grid-cols-2'
                : availableLanguages.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-4'
            )}
          >
            {availableLanguages.map((lang) => {
              const langInfo = LANGUAGE_META[lang];
              const isSelected = lang === selectedLang;
              return (
                <button
                  key={lang}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedLang(lang)}
                  className={cn(
                    'flex min-h-12 flex-col items-center justify-center rounded-xl border px-3 py-2 text-center transition-all outline-none',
                    'focus-visible:ring-ring/40 focus-visible:ring-[3px]',
                    isSelected
                      ? 'border-brand-primary bg-brand-primary text-white shadow-xs ring-1 ring-brand-turquoise/30 dark:border-brand-turquoise dark:bg-brand-turquoise dark:text-[#062027]'
                      : 'border-border bg-muted/40 text-foreground hover:border-brand-turquoise/45 hover:bg-card'
                  )}
                >
                  <span className="text-sm font-semibold leading-tight">
                    {langInfo.nativeName}
                  </span>
                  {langInfo.nativeName !== langInfo.name && (
                    <span
                      className={cn(
                        'mt-0.5 text-[11px]',
                        isSelected ? 'opacity-80' : 'text-muted-foreground'
                      )}
                    >
                      {langInfo.name}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Loading State — Unmounts previous language audio immediately */}
        {medicineQuery.isPending && (
          <div className="space-y-4" aria-label={strings.audioLoading}>
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        )}

        {/* Not Found / Error States */}
        {medicineQuery.isError && (
          <Card className="rounded-2xl">
            <CardContent className="flex flex-col items-center px-6 py-10 text-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-border bg-secondary text-secondary-foreground">
                <Pill className="size-6" aria-hidden="true" />
              </div>
              <h1 className="font-[var(--font-display)] text-lg font-bold text-foreground">
                {isNotFound ? strings.notFoundTitle : strings.loadErrorTitle}
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                {isNotFound ? strings.notFoundDescription : strings.loadErrorDescription}
              </p>
              {!isNotFound && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={medicineQuery.isFetching}
                  onClick={() => void medicineQuery.refetch()}
                  className="mt-5"
                >
                  <RefreshCw
                    className={cn(
                      'size-3.5',
                      medicineQuery.isFetching && 'animate-spin'
                    )}
                    aria-hidden="true"
                  />
                  <span>{strings.retry}</span>
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Patient Medicine Content — Strictly Synchronized with Active Language */}
        {data && (
          <div
            dir={meta.dir}
            data-testid="public-medicine-content"
            data-language={activeLang}
            className="space-y-4"
          >
            {/* 1. Medicine Image + Name + Description Hero Card */}
            <Card className="overflow-hidden rounded-2xl border-border py-0 shadow-[var(--shadow-clinical-lg)]">
              {data.imageUrl && (
                <div className="flex min-h-44 items-center justify-center border-b border-border bg-[#F4F9FA] p-5 dark:bg-muted/35 sm:p-7">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={data.imageUrl}
                    alt={data.medicine.name}
                    data-testid="public-medicine-image"
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    className="max-h-56 w-auto max-w-full rounded-xl object-contain"
                  />
                </div>
              )}

              <div className="border-b border-[#08B3AB]/25 bg-brand-primary px-5 py-6 text-white sm:px-6">
                <p className="text-xs font-medium tracking-wide text-[#8FF2EC]">
                  {strings.genericNameLabel}: {data.medicine.genericName}
                </p>
                <h1 className="mt-1.5 font-[var(--font-display)] text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
                  {data.medicine.name}
                </h1>
              </div>

              {data.medicine.description && (
                <div className="bg-card px-5 py-4.5 sm:px-6">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-primary dark:text-brand-turquoise">
                    <Info className="size-3.5 shrink-0 text-brand-turquoise-strong" aria-hidden="true" />
                    <span>{strings.description}</span>
                  </h2>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-foreground">
                    {data.medicine.description}
                  </p>
                </div>
              )}
            </Card>

            {/* 2. Strictly Language-Synchronized Audio Player — NEVER substitutes another language */}
            {isAudioReadyForActiveLang && data.audioUrl ? (
              <MedicineAudioPlayer
                key={`${activeLang}:${data.audioUrl}`}
                src={data.audioUrl}
                language={activeLang}
                languageName={meta.nativeName}
                strings={strings}
                onRetryAvailability={() => void medicineQuery.refetch()}
              />
            ) : audioStatus === 'generating' ? (
              <section
                role="status"
                aria-live="polite"
                data-testid="medicine-audio-generating"
                className="flex flex-col gap-3 rounded-2xl border border-brand-teal/25 bg-accent/40 px-4 py-4 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex items-center gap-2.5">
                  <Loader2
                    className="size-4 shrink-0 animate-spin text-brand-teal-strong"
                    aria-hidden="true"
                  />
                  <span>{strings.audioGenerating}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void medicineQuery.refetch()}
                  className="self-start sm:self-auto"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  <span>{strings.audioRetryCheck}</span>
                </Button>
              </section>
            ) : (
              <section
                data-testid="medicine-audio-unavailable"
                className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex items-center gap-2.5">
                  <Volume2 className="size-4 shrink-0 opacity-60" aria-hidden="true" />
                  <span>{strings.audioUnavailable}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void medicineQuery.refetch()}
                  className="self-start sm:self-auto"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  <span>{strings.audioRetryCheck}</span>
                </Button>
              </section>
            )}

            {/* 3. Usage Instructions — Highlighted Primary Card */}
            <section className="rounded-2xl border border-brand-turquoise/35 border-s-4 border-s-brand-turquoise bg-accent/55 p-5 shadow-[var(--shadow-clinical)] sm:p-6">
              <h2 className="flex items-center gap-2.5 font-[var(--font-display)] text-base font-bold text-foreground sm:text-lg">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-turquoise-strong text-white">
                  <ClipboardList className="size-4" aria-hidden="true" />
                </span>
                <span>{strings.usageInstructions}</span>
              </h2>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-foreground">
                {data.medicine.usageInstructions || strings.noSectionContent}
              </p>
            </section>

            {/* 4. Indications */}
            {data.medicine.indications && (
              <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-clinical)] sm:p-6">
                <h2 className="flex items-center gap-2.5 font-[var(--font-display)] text-base font-semibold text-foreground">
                  <Stethoscope className="size-4 shrink-0 text-brand-teal-strong" aria-hidden="true" />
                  <span>{strings.indications}</span>
                </h2>
                <p className="mt-2.5 whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">
                  {data.medicine.indications}
                </p>
              </section>
            )}

            {/* 5. Important Warnings — Prominent Safety Callout */}
            <section
              aria-label={strings.warnings}
              className="rounded-2xl border border-amber-300 bg-amber-50/85 p-5 dark:border-amber-500/35 dark:bg-amber-500/10 sm:p-6"
            >
              <h2 className="flex items-center gap-2.5 font-[var(--font-display)] text-base font-bold text-amber-950 dark:text-amber-200 sm:text-lg">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                </span>
                <span>{strings.warnings}</span>
              </h2>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-amber-950/90 dark:text-amber-100">
                {data.medicine.warnings || strings.noSectionContent}
              </p>
            </section>

            {/* 6. Possible Side Effects */}
            <section
              aria-label={strings.sideEffects}
              className="rounded-2xl border border-rose-200 bg-rose-50/75 p-5 dark:border-rose-500/30 dark:bg-rose-500/10 sm:p-6"
            >
              <h2 className="flex items-center gap-2.5 font-[var(--font-display)] text-base font-bold text-rose-950 dark:text-rose-200 sm:text-lg">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                  <ShieldAlert className="size-4" aria-hidden="true" />
                </span>
                <span>{strings.sideEffects}</span>
              </h2>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-rose-950/90 dark:text-rose-100">
                {data.medicine.sideEffects || strings.noSectionContent}
              </p>
            </section>

            {/* 7. Patient Feedback & Optional Google Maps Review */}
            <PatientFeedbackSection
              key={qrToken}
              qrToken={qrToken}
              language={activeLang}
              dir={meta.dir}
              strings={strings}
            />
          </div>
        )}
      </div>
    </PublicShell>
  );
}
