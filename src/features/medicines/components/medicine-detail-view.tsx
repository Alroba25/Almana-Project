'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calendar,
  ClipboardList,
  ExternalLink,
  Info,
  Loader2,
  Pencil,
  QrCode,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Volume2,
} from 'lucide-react';
import { ErrorState } from '@/components/common/error-state';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import type { AdminMedicine } from '@/types/medicine';
import { formatDateTime } from '@/utils/format';
import {
  useAudioGenerationNotifications,
  useDeleteMedicineMutation,
  useMedicineDetail,
  useRetryMedicineAudioMutation,
} from '../hooks/use-medicines';
import { DeleteMedicineDialog } from './delete-medicine-dialog';
import {
  getAudioStatusBadgeVariant,
  MedicineAudioStatusPanel,
} from './medicine-audio-status-panel';
import { MedicineNotFoundState } from './medicine-not-found';

interface MedicineDetailViewProps {
  id: string;
}

function resolveField(
  medicine: AdminMedicine,
  lang: SupportedLanguage,
  field: 'name' | 'description' | 'indications' | 'usageInstructions' | 'warnings' | 'sideEffects'
): { value: string; isFallback: boolean } {
  const translated = medicine.translations[lang]?.[field]?.trim();
  if (translated) {
    return { value: translated, isFallback: false };
  }
  const baseValue = medicine[field]?.trim() ?? '';
  return { value: baseValue, isFallback: Boolean(baseValue) };
}

export function MedicineDetailView({ id }: MedicineDetailViewProps) {
  const router = useRouter();
  const { locale, t } = useAdminLocale();
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(locale);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [retryingAudioLang, setRetryingAudioLang] =
    useState<SupportedLanguage | null>(null);

  const medicineQuery = useMedicineDetail(id);
  const deleteMutation = useDeleteMedicineMutation();
  const retryAudioMutation = useRetryMedicineAudioMutation(id);

  useAudioGenerationNotifications(medicineQuery.data);

  if (medicineQuery.isPending) {
    return <PageSkeleton />;
  }

  const isNotFound =
    medicineQuery.isError &&
    isApiError(medicineQuery.error) &&
    (medicineQuery.error.status === 404 || medicineQuery.error.status === 400);

  if (isNotFound) {
    return <MedicineNotFoundState />;
  }

  if (medicineQuery.isError || !medicineQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t.medicines.detailPageTitle}
          backHref={ROUTES.MEDICINES}
          backLabel={t.medicines.backToMedicines}
        />
        <ErrorState
          error={medicineQuery.error}
          title={t.medicines.loadDetailError}
          onRetry={() => void medicineQuery.refetch()}
        />
      </div>
    );
  }

  const medicine = medicineQuery.data;

  const handleConfirmDelete = () => {
    deleteMutation.mutate(medicine.id, {
      onSuccess: () => {
        setIsDeleteOpen(false);
        router.push(ROUTES.MEDICINES);
      },
    });
  };

  const handleRetryAudio = (lang: SupportedLanguage) => {
    setRetryingAudioLang(lang);
    retryAudioMutation.mutate(lang, {
      onSettled: () => setRetryingAudioLang(null),
    });
  };

  const sourceLanguage = medicine.sourceLanguage ?? 'en';
  const supportedLanguages =
    medicine.supportedLanguages && medicine.supportedLanguages.length > 0
      ? medicine.supportedLanguages
      : [...SUPPORTED_LANGUAGES];
  const readyAudioLangs = supportedLanguages.filter((lang) => {
    const meta = medicine.audioMeta?.[lang];
    return meta ? meta.status === 'ready' && Boolean(meta.url) : Boolean(medicine.audioFiles[lang]);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={medicine.name}
        badge={medicine.isActive ? t.common.active : t.common.inactive}
        badgeVariant={medicine.isActive ? 'success' : 'secondary'}
        description={medicine.genericName}
        backHref={ROUTES.MEDICINES}
        backLabel={t.medicines.backToMedicines}
        actions={
          <>
            {medicine.qrCode.token && medicine.isActive && (
              <Button asChild variant="outline">
                <Link
                  href={ROUTES.publicMedicine(medicine.qrCode.token)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  <span>{t.medicines.patientView}</span>
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={ROUTES.medicineEdit(medicine.id)}>
                <Pencil className="size-4" aria-hidden="true" />
                <span>{t.common.edit}</span>
              </Link>
            </Button>
            <Button asChild>
              <Link href={ROUTES.medicineQr(medicine.id)}>
                <QrCode className="size-4" aria-hidden="true" />
                <span>{t.medicines.qrLabel}</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsDeleteOpen(true)}
              aria-label={t.medicines.deleteConfirm}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </>
        }
      />

      {/* Compact record overview + optional medicine photo */}
      <div className={cn('grid gap-4', medicine.image?.url ? 'lg:grid-cols-4' : 'sm:grid-cols-3')}>
        {medicine.image?.url && (
          <Card className="overflow-hidden py-0 lg:row-span-1">
            <CardContent className="flex h-full items-center justify-center bg-muted/20 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={medicine.image.url}
                alt={medicine.name}
                className="max-h-36 w-full rounded-lg object-contain"
              />
            </CardContent>
          </Card>
        )}

        <Card className="gap-1.5 py-4">
          <CardContent className="px-5">
            <p className="text-xs font-medium text-muted-foreground">
              {t.medicines.genericName}
            </p>
            <p className="mt-1 font-[var(--font-display)] text-sm font-semibold text-foreground">
              {medicine.genericName}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-1.5 py-4">
          <CardContent className="px-5">
            <p className="text-xs font-medium text-muted-foreground">
              {t.medicines.audioLanguages}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {readyAudioLangs.length > 0 ? (
                readyAudioLangs.map((l) => (
                  <Badge key={l} variant="teal">
                    <Volume2 className="size-3" aria-hidden="true" />
                    <span>{t.languageNames[l]}</span>
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t.medicines.noAudioAttached}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-1.5 py-4">
          <CardContent className="px-5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Calendar className="size-3.5" aria-hidden="true" />
              <span>{t.medicines.lastUpdated}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {formatDateTime(medicine.updatedAt ?? medicine.createdAt, locale)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Multilingual clinical content viewer */}
      <Card>
        <CardHeader className="border-b border-border">
          <div>
            <CardTitle>{t.medicines.clinicalContentTitle}</CardTitle>
            <CardDescription className="mt-1">
              {t.medicines.clinicalContentDesc}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <Tabs
            value={selectedLang}
            onValueChange={(value) => setSelectedLang(value as SupportedLanguage)}
          >
            <TabsList className="w-full justify-start">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const meta = LANGUAGE_META[lang];
                const audioStatus = medicine.audioMeta?.[lang]?.status;
                const hasReadyAudio = audioStatus
                  ? audioStatus === 'ready'
                  : Boolean(medicine.audioFiles[lang]);
                return (
                  <TabsTrigger key={lang} value={lang}>
                    <span>{t.languageNames[lang]}</span>
                    {meta.nativeName !== t.languageNames[lang] && (
                      <span className="hidden text-xs opacity-75 sm:inline">
                        {meta.nativeName}
                      </span>
                    )}
                    {audioStatus === 'generating' ? (
                      <Loader2
                        className="size-3.5 animate-spin text-brand-teal-strong"
                        aria-hidden="true"
                      />
                    ) : audioStatus === 'failed' || audioStatus === 'outdated' ? (
                      <Badge
                        variant={getAudioStatusBadgeVariant(audioStatus)}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {t.medicineForm.audioStatusLabel[audioStatus]}
                      </Badge>
                    ) : hasReadyAudio ? (
                      <Volume2 className="size-3.5 text-brand-teal-strong" aria-hidden="true" />
                    ) : null}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {SUPPORTED_LANGUAGES.map((lang) => {
              const meta = LANGUAGE_META[lang];
              const langLabel = t.languageNames[lang];
              const localizedName = resolveField(medicine, lang, 'name');
              const usage = resolveField(medicine, lang, 'usageInstructions');
              const description = resolveField(medicine, lang, 'description');
              const indications = resolveField(medicine, lang, 'indications');
              const warnings = resolveField(medicine, lang, 'warnings');
              const sideEffects = resolveField(medicine, lang, 'sideEffects');
              const isApproved =
                supportedLanguages.includes(lang) &&
                (lang === sourceLanguage ||
                  medicine.translationStatus?.[lang] === 'approved');

              return (
                <TabsContent key={lang} value={lang} className="space-y-4 pt-2">
                  <div
                    dir={meta.dir}
                    className={cn(
                      'space-y-4',
                      meta.dir === 'rtl' && 'text-right'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          {t.medicines.displayNameFor(langLabel)}
                        </p>
                        <p className="mt-0.5 font-[var(--font-display)] text-base font-semibold text-foreground">
                          {localizedName.value || medicine.name}
                        </p>
                      </div>
                      {localizedName.isFallback && (
                        <Badge variant="secondary">{t.medicines.defaultFallback}</Badge>
                      )}
                    </div>

                    {supportedLanguages.includes(lang) && (
                      <MedicineAudioStatusPanel
                        language={lang}
                        audioMeta={medicine.audioMeta?.[lang]}
                        fallbackAudioUrl={medicine.audioFiles[lang]}
                        isApproved={isApproved}
                        onRetry={handleRetryAudio}
                        isRetrying={retryingAudioLang === lang}
                      />
                    )}

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-xl border border-brand-teal/25 bg-accent/35 p-4 md:col-span-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <ClipboardList className="size-4 text-brand-teal-strong" aria-hidden="true" />
                          <span>{t.medicines.sectionUsage}</span>
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/90">
                          {usage.value || t.medicines.noUsageRecorded}
                        </p>
                      </div>

                      <div className="rounded-xl border border-border bg-card p-4">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Info className="size-4 text-muted-foreground" aria-hidden="true" />
                          <span>{t.medicines.sectionDescription}</span>
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                          {description.value || t.medicines.noDescriptionRecorded}
                        </p>
                      </div>

                      <div className="rounded-xl border border-border bg-card p-4">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Stethoscope className="size-4 text-muted-foreground" aria-hidden="true" />
                          <span>{t.medicines.sectionIndications}</span>
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                          {indications.value || t.medicines.noIndicationsRecorded}
                        </p>
                      </div>

                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
                          <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                          <span>{t.medicines.sectionWarnings}</span>
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-amber-950/90 dark:text-amber-100/90">
                          {warnings.value || t.medicines.noWarningsRecorded}
                        </p>
                      </div>

                      <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-500/30 dark:bg-rose-500/10">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-950 dark:text-rose-200">
                          <ShieldAlert className="size-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                          <span>{t.medicines.sectionSideEffects}</span>
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-rose-950/90 dark:text-rose-100/90">
                          {sideEffects.value || t.medicines.noSideEffectsRecorded}
                        </p>
                      </div>
                    </div>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </CardContent>
      </Card>

      <DeleteMedicineDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        medicineName={medicine.name}
        isDeleting={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
