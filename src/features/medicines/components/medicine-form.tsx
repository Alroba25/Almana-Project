'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { useAdminLocale } from '@/context/admin-locale-context';
import type {
  SourceLanguage,
  TranslationReviewStatus,
} from '@/lib/translation/types';
import {
  notifyError,
  notifyLoading,
  notifySuccess,
  notifyWarning,
} from '@/lib/toast';
import { cn } from '@/lib/utils';
import {
  createEmptyMedicineFormValues,
  createMedicineFormSchema,
  type MedicineFormValues,
} from '@/schemas/medicine';
import {
  TranslationClientError,
  translationService,
} from '@/services/translation.service';
import type {
  MedicineAudioFilesMap,
  MedicineAudioMetaMap,
} from '@/types/medicine';
import {
  getAudioStatusBadgeVariant,
  MedicineAudioStatusPanel,
} from './medicine-audio-status-panel';
import { MedicineImageUploader } from './medicine-image-uploader';

interface MedicineFormProps {
  mode: 'create' | 'edit';
  initialValues?: MedicineFormValues;
  initialReviewStatuses?: Record<SupportedLanguage, TranslationReviewStatus>;
  imageUrl?: string | null;
  stagedImageFile?: File | null;
  onSelectImageFile?: (file: File) => void;
  onRemoveImage?: () => void;
  isUploadingImage?: boolean;
  imageUploadProgress?: number | null;
  isRemovingImage?: boolean;
  audioMeta?: MedicineAudioMetaMap;
  audioFiles?: MedicineAudioFilesMap;
  onRetryAudio?: (lang: SupportedLanguage) => void;
  retryingAudioLang?: SupportedLanguage | null;
  cancelHref: string;
  isSubmitting: boolean;
  onSubmit: (
    values: MedicineFormValues,
    reviewStatuses: Record<SupportedLanguage, TranslationReviewStatus>
  ) => void;
}

const TRANSLATION_TOAST_ID = 'medicine-translation-operation';

const DEFAULT_REVIEW_STATUSES: Record<SupportedLanguage, TranslationReviewStatus> = {
  en: 'approved',
  ar: 'not_translated',
  ku: 'not_translated',
  hi: 'not_translated',
};

const EMPTY_FLAGS: Record<SupportedLanguage, boolean> = {
  en: false,
  ar: false,
  ku: false,
  hi: false,
};

function getStatusBadgeVariant(
  status: TranslationReviewStatus
): 'secondary' | 'teal' | 'warning' | 'success' | 'destructive' {
  switch (status) {
    case 'approved':
      return 'success';
    case 'needs_review':
      return 'warning';
    case 'translating':
      return 'teal';
    case 'failed':
      return 'destructive';
    case 'not_translated':
    default:
      return 'secondary';
  }
}

export function MedicineForm({
  mode,
  initialValues,
  initialReviewStatuses,
  imageUrl,
  stagedImageFile,
  onSelectImageFile,
  onRemoveImage,
  isUploadingImage = false,
  imageUploadProgress = null,
  isRemovingImage = false,
  audioMeta,
  audioFiles,
  onRetryAudio,
  retryingAudioLang = null,
  cancelHref,
  isSubmitting,
  onSubmit,
}: MedicineFormProps) {
  const { locale, t } = useAdminLocale();

  const defaultSource: SourceLanguage = initialValues?.sourceLanguage ?? locale;
  const resolvedInitialValues = useMemo(
    () => initialValues ?? createEmptyMedicineFormValues(defaultSource),
    [initialValues, defaultSource]
  );

  const schema = useMemo(
    () => createMedicineFormSchema(t.medicineForm.validation),
    [t.medicineForm.validation]
  );

  const form = useForm<MedicineFormValues>({
    resolver: zodResolver(schema),
    defaultValues: resolvedInitialValues,
  });

  const sourceLanguage = useWatch({
    control: form.control,
    name: 'sourceLanguage',
  });
  const supportedLanguages = useWatch({
    control: form.control,
    name: 'supportedLanguages',
  });
  const watchedTranslations = useWatch({
    control: form.control,
    name: 'translations',
  });

  const targetLanguages = useMemo(
    () => supportedLanguages.filter((lang) => lang !== sourceLanguage),
    [supportedLanguages, sourceLanguage]
  );

  const [selectedReviewTab, setSelectedReviewTab] = useState<SupportedLanguage>(
    () =>
      resolvedInitialValues.supportedLanguages.find(
        (lang) => lang !== resolvedInitialValues.sourceLanguage
      ) ?? 'ar'
  );

  const [reviewStatuses, setReviewStatuses] = useState<
    Record<SupportedLanguage, TranslationReviewStatus>
  >(() => {
    if (initialReviewStatuses) return { ...initialReviewStatuses };
    return {
      ...DEFAULT_REVIEW_STATUSES,
      en: defaultSource === 'en' ? 'approved' : 'not_translated',
      ar: defaultSource === 'ar' ? 'approved' : 'not_translated',
    };
  });

  const [manuallyEdited, setManuallyEdited] =
    useState<Record<SupportedLanguage, boolean>>(EMPTY_FLAGS);
  const [numericWarnings, setNumericWarnings] =
    useState<Record<SupportedLanguage, boolean>>(EMPTY_FLAGS);
  const [isTranslatingAny, setIsTranslatingAny] = useState(false);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const inFlightTranslationRef = useRef(false);

  const activeReviewTab: SupportedLanguage | null =
    targetLanguages.length === 0
      ? null
      : targetLanguages.includes(selectedReviewTab)
        ? selectedReviewTab
        : (targetLanguages[0] ?? null);

  const sourceMeta = LANGUAGE_META[sourceLanguage];
  const sourceLanguageName = t.languageNames[sourceLanguage];
  const failedTargets = targetLanguages.filter(
    (lang) => reviewStatuses[lang] === 'failed'
  );

  const orderedSupportedLanguages = useMemo(() => {
    const rest = supportedLanguages.filter((lang) => lang !== sourceLanguage);
    return [sourceLanguage, ...rest];
  }, [sourceLanguage, supportedLanguages]);

  const handleSourceLanguageChange = (nextSource: SourceLanguage) => {
    if (nextSource === sourceLanguage) return;

    const currentSupported = form.getValues('supportedLanguages');
    const nextSupported = Array.from(
      new Set<SupportedLanguage>([nextSource, ...currentSupported])
    );

    form.setValue('sourceLanguage', nextSource);
    form.setValue('supportedLanguages', nextSupported);

    setReviewStatuses((prev) => ({
      ...prev,
      [nextSource]: 'approved',
      [sourceLanguage]:
        prev[sourceLanguage] === 'approved' ? 'needs_review' : prev[sourceLanguage],
    }));
  };

  const handleToggleSupportedLanguage = (lang: SupportedLanguage) => {
    if (lang === sourceLanguage) return;

    const current = form.getValues('supportedLanguages');
    const exists = current.includes(lang);
    const next = exists
      ? current.filter((item) => item !== lang)
      : [...current, lang];

    form.setValue('supportedLanguages', next, { shouldValidate: true });
    if (!exists) {
      setSelectedReviewTab(lang);
    }
  };

  const hasTargetContent = (lang: SupportedLanguage): boolean => {
    const entry = watchedTranslations?.[lang];
    if (!entry) return false;
    return Boolean(
      entry.name?.trim() ||
        entry.description?.trim() ||
        entry.indications?.trim() ||
        entry.usageInstructions?.trim() ||
        entry.warnings?.trim() ||
        entry.sideEffects?.trim()
    );
  };

  const runTranslation = async (
    requestedLanguages: SupportedLanguage[],
    options: { allowOverwriteManual: boolean }
  ) => {
    if (inFlightTranslationRef.current) {
      return;
    }

    const values = form.getValues();
    const sourceFields = {
      name: values.name.trim(),
      description: values.description.trim(),
      indications: values.indications.trim(),
      usageInstructions: values.usageInstructions.trim(),
      warnings: values.warnings.trim(),
      sideEffects: values.sideEffects.trim(),
    };

    const hasSourceText = Object.values(sourceFields).some((v) => v.length > 0);
    if (!hasSourceText) {
      notifyWarning(t.medicineForm.validation.enterSourceBeforeTranslate, undefined, {
        id: TRANSLATION_TOAST_ID,
      });
      return;
    }

    if (requestedLanguages.length === 0) {
      notifyWarning(t.medicineForm.validation.selectTargetBeforeTranslate, undefined, {
        id: TRANSLATION_TOAST_ID,
      });
      return;
    }

    const eligibleTargets = Array.from(
      new Set(
        requestedLanguages.filter((lang) => {
          if (lang === values.sourceLanguage) return false;
          if (
            !options.allowOverwriteManual &&
            (manuallyEdited[lang] || reviewStatuses[lang] === 'approved')
          ) {
            return false;
          }
          return true;
        })
      )
    );

    if (eligibleTargets.length === 0) {
      notifyWarning(
        t.toasts.skippedEditedTitle,
        t.medicineForm.validation.noPendingTargets,
        { id: TRANSLATION_TOAST_ID }
      );
      return;
    }

    inFlightTranslationRef.current = true;
    setServiceUnavailable(false);
    setIsTranslatingAny(true);
    setReviewStatuses((prev) => {
      const next = { ...prev };
      for (const lang of eligibleTargets) {
        next[lang] = 'translating';
      }
      return next;
    });

    notifyLoading(t.toasts.translatingLoading, undefined, {
      id: TRANSLATION_TOAST_ID,
    });

    // Step 1: Execute the backend translation request independently of UI updates.
    let response: Awaited<ReturnType<typeof translationService.translateMedicine>>;
    try {
      response = await translationService.translateMedicine({
        sourceLanguage: values.sourceLanguage,
        targetLanguages: eligibleTargets,
        sourceContent: {
          ...sourceFields,
          genericName: values.genericName.trim(),
        },
      });
    } catch (error) {
      setReviewStatuses((prev) => {
        const next = { ...prev };
        for (const lang of eligibleTargets) {
          next[lang] = 'failed';
        }
        return next;
      });

      if (error instanceof TranslationClientError) {
        if (
          error.code === 'TRANSLATION_NOT_CONFIGURED' ||
          error.code === 'TRANSLATION_CREDENTIALS_INVALID'
        ) {
          setServiceUnavailable(true);
          notifyWarning(
            t.toasts.translationUnavailableTitle,
            t.toasts.translationUnavailableDesc,
            { id: TRANSLATION_TOAST_ID }
          );
        } else if (
          error.code === 'TRANSLATION_RATE_LIMITED' ||
          error.code === 'TRANSLATION_UNAVAILABLE'
        ) {
          notifyWarning(
            t.toasts.translationBusyTitle,
            t.toasts.translationBusyDesc,
            { id: TRANSLATION_TOAST_ID }
          );
        } else if (error.code === 'TRANSLATION_TIMEOUT') {
          notifyError(t.toasts.translationTimeoutTitle, t.toasts.translationFailedTitle, {
            id: TRANSLATION_TOAST_ID,
            description: t.toasts.translationTimeoutDesc,
          });
        } else {
          notifyError(t.toasts.translationFailedTitle, t.toasts.translationFailedTitle, {
            id: TRANSLATION_TOAST_ID,
            description: t.toasts.translationFailedDesc,
          });
        }
      } else {
        notifyError(t.toasts.translationFailedTitle, t.toasts.translationFailedTitle, {
          id: TRANSLATION_TOAST_ID,
          description: t.toasts.translationFailedDesc,
        });
      }

      inFlightTranslationRef.current = false;
      setIsTranslatingAny(false);
      return;
    }

    // Step 2: Compute exact outcomes synchronously before updating React state.
    // Never derive outcome counts inside a deferred React state updater callback.
    const nextStatusesByLang: Partial<Record<SupportedLanguage, TranslationReviewStatus>> = {};
    const nextWarningsByLang: Partial<Record<SupportedLanguage, boolean>> = {};
    const succeededLangs: SupportedLanguage[] = [];
    const failedLangs: SupportedLanguage[] = [];

    for (const lang of eligibleTargets) {
      const outcome = response.results[lang];
      if (outcome && outcome.status === 'needs_review') {
        nextStatusesByLang[lang] = 'needs_review';
        nextWarningsByLang[lang] = outcome.numericWarning;
        succeededLangs.push(lang);
      } else {
        nextStatusesByLang[lang] = 'failed';
        failedLangs.push(lang);
      }
    }

    // Step 3: Apply UI/form updates safely without ever turning a confirmed
    // backend translation success into a failure toast.
    try {
      setReviewStatuses((prev) => ({ ...prev, ...nextStatusesByLang }));
      setNumericWarnings((prev) => ({ ...prev, ...nextWarningsByLang }));

      for (const lang of succeededLangs) {
        const outcome = response.results[lang];
        if (outcome && outcome.status === 'needs_review') {
          form.setValue(`translations.${lang}`, {
            name: outcome.fields.name,
            description: outcome.fields.description,
            indications: outcome.fields.indications,
            usageInstructions: outcome.fields.usageInstructions,
            warnings: outcome.fields.warnings,
            sideEffects: outcome.fields.sideEffects,
          });
        }
      }

      if (succeededLangs.length > 0) {
        setManuallyEdited((prev) => {
          const next = { ...prev };
          for (const lang of succeededLangs) {
            next[lang] = false;
          }
          return next;
        });
      }
    } finally {
      inFlightTranslationRef.current = false;
      setIsTranslatingAny(false);
    }

    // Step 4: Emit exactly one final toast replacing the loading toast.
    if (succeededLangs.length > 0 && failedLangs.length === 0) {
      notifySuccess(
        t.toasts.translationCompleteTitle,
        t.toasts.translationCompleteDesc,
        { id: TRANSLATION_TOAST_ID }
      );
    } else if (succeededLangs.length > 0 && failedLangs.length > 0) {
      notifyWarning(
        t.toasts.translationPartialTitle,
        t.toasts.translationPartialDesc,
        { id: TRANSLATION_TOAST_ID }
      );
    } else {
      notifyError(t.toasts.translationFailedTitle, t.toasts.translationFailedTitle, {
        id: TRANSLATION_TOAST_ID,
        description: t.toasts.translationFailedDesc,
      });
    }
  };

  const handleMarkTargetEdited = (lang: SupportedLanguage) => {
    setManuallyEdited((prev) => (prev[lang] ? prev : { ...prev, [lang]: true }));
    setReviewStatuses((prev) => {
      if (
        prev[lang] === 'approved' ||
        prev[lang] === 'not_translated' ||
        prev[lang] === 'failed'
      ) {
        return { ...prev, [lang]: 'needs_review' };
      }
      return prev;
    });
  };

  const handleApproveLanguage = (lang: SupportedLanguage) => {
    setReviewStatuses((prev) => ({ ...prev, [lang]: 'approved' }));
    setNumericWarnings((prev) => ({ ...prev, [lang]: false }));
    notifySuccess(
      t.toasts.translationApprovedTitle,
      t.toasts.translationApprovedDesc(t.languageNames[lang])
    );
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values, reviewStatuses))}
        noValidate
        className="space-y-6"
      >
        {/* 1. Basic Medicine Information + Clean Active / QR Visibility Toggle */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="min-w-0 text-start">
              <CardTitle>{t.medicineForm.sectionBasicTitle}</CardTitle>
              <CardDescription className="mt-1">
                {t.medicineForm.sectionBasicDesc(sourceLanguageName)}
              </CardDescription>
            </div>
            <CardAction>
              <Badge variant="secondary" className="whitespace-nowrap">
                {sourceMeta.shortCode} · {sourceMeta.nativeName}
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Active / QR Visibility Toggle — Dedicated full-width RTL/LTR row */}
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <div
                  data-testid="medicine-active-toggle-row"
                  className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <div className="min-w-0 flex-1 space-y-1 text-start">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                        {t.medicineForm.medicineStatusLabel}:
                      </span>
                      <Badge
                        variant={field.value ? 'success' : 'secondary'}
                        className="whitespace-nowrap"
                      >
                        {field.value ? t.common.active : t.common.inactive}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {field.value
                        ? t.medicineForm.visibleViaQr
                        : t.medicineForm.hiddenFromPatients}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-end border-t border-border/60 pt-3 sm:border-t-0 sm:pt-0">
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isSubmitting}
                      aria-label={t.medicineForm.toggleActiveAria}
                    />
                  </div>
                </div>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.nameLabel}</FormLabel>
                    <FormControl>
                      <Input
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.namePlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="genericName"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.genericNameLabel}</FormLabel>
                    <FormControl>
                      <Input
                        dir="auto"
                        placeholder={t.medicineForm.genericNamePlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Separator />

            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="usageInstructions"
                render={({ field }) => (
                  <FormItem className="text-start md:col-span-2">
                    <FormLabel>{t.medicineForm.usageLabel}</FormLabel>
                    <FormControl>
                      <Textarea
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.usagePlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.descriptionLabel}</FormLabel>
                    <FormControl>
                      <Textarea
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.descriptionPlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="indications"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.indicationsLabel}</FormLabel>
                    <FormControl>
                      <Textarea
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.indicationsPlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="warnings"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.warningsLabel}</FormLabel>
                    <FormControl>
                      <Textarea
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.warningsPlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="sideEffects"
                render={({ field }) => (
                  <FormItem className="text-start">
                    <FormLabel>{t.medicineForm.sideEffectsLabel}</FormLabel>
                    <FormControl>
                      <Textarea
                        dir={sourceMeta.dir}
                        placeholder={t.medicineForm.sideEffectsPlaceholder}
                        disabled={isSubmitting}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Source Language & Supported Languages */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="min-w-0 text-start">
              <CardTitle>{t.medicineForm.sectionLanguagesTitle}</CardTitle>
              <CardDescription className="mt-1">
                {t.medicineForm.sectionLanguagesDesc}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="space-y-2.5 text-start">
              <p className="text-xs font-semibold text-foreground">
                {t.medicineForm.sourceLanguageFieldLabel}
              </p>
              <div
                role="radiogroup"
                aria-label={t.medicineForm.sourceLanguageFieldLabel}
                className="grid gap-3 sm:grid-cols-2"
              >
                {(['en', 'ar'] as const).map((lang) => {
                  const isSelected = sourceLanguage === lang;
                  const meta = LANGUAGE_META[lang];
                  return (
                    <button
                      key={lang}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isSubmitting || isTranslatingAny}
                      onClick={() => handleSourceLanguageChange(lang)}
                      className={cn(
                        'flex items-start justify-between gap-3 rounded-xl border p-4 text-start transition-all outline-none',
                        'focus-visible:ring-ring/40 focus-visible:ring-[3px] disabled:opacity-60',
                        isSelected
                          ? 'border-brand-teal bg-accent/60 ring-1 ring-brand-teal/30'
                          : 'border-border bg-card hover:border-brand-teal/40 hover:bg-muted/30'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-[var(--font-display)] text-sm font-semibold text-foreground">
                            {t.languageNames[lang]}
                          </span>
                          <Badge variant={isSelected ? 'teal' : 'secondary'}>
                            {meta.nativeName}
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {lang === 'ar'
                            ? t.medicineForm.sourceLanguageArabicDesc
                            : t.medicineForm.sourceLanguageEnglishDesc}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
                          isSelected
                            ? 'border-brand-teal-strong bg-brand-teal-strong text-white'
                            : 'border-input bg-card'
                        )}
                      >
                        {isSelected && <Check className="size-3" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            <div className="space-y-2.5 text-start">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  {t.medicineForm.stepLanguagesTitle}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.medicineForm.stepLanguagesDesc}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const meta = LANGUAGE_META[lang];
                  const isSource = lang === sourceLanguage;
                  const isSelected = supportedLanguages.includes(lang);

                  return (
                    <button
                      key={lang}
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-disabled={isSource}
                      disabled={isSource || isSubmitting}
                      onClick={() => handleToggleSupportedLanguage(lang)}
                      className={cn(
                        'flex flex-col justify-between gap-3 rounded-xl border p-3.5 text-start transition-all outline-none',
                        'focus-visible:ring-ring/40 focus-visible:ring-[3px]',
                        isSource
                          ? 'border-brand-navy/35 bg-secondary/70 cursor-default'
                          : isSelected
                            ? 'border-brand-teal bg-accent/55 hover:bg-accent/75'
                            : 'border-border bg-card opacity-75 hover:opacity-100 hover:border-input'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">
                            {t.languageNames[lang]}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {meta.nativeName}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-md border',
                            isSource
                              ? 'border-brand-navy bg-brand-navy text-white'
                              : isSelected
                                ? 'border-brand-teal-strong bg-brand-teal-strong text-white'
                                : 'border-input bg-card'
                          )}
                        >
                          {isSource ? (
                            <Lock className="size-3" aria-hidden="true" />
                          ) : isSelected ? (
                            <Check className="size-3" aria-hidden="true" />
                          ) : null}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            isSource ? 'default' : isSelected ? 'teal' : 'outline'
                          }
                          className="whitespace-nowrap"
                        >
                          {isSource
                            ? t.medicineForm.sourceBadge
                            : isSelected
                              ? t.medicineForm.includedBadge
                              : t.medicineForm.optionalBadge}
                        </Badge>
                        <span className="font-[var(--font-mono)] text-[10px] text-muted-foreground">
                          {meta.shortCode}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 3. Translation Review */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="min-w-0 text-start">
              <div className="flex items-center gap-2">
                <Languages
                  className="size-4 shrink-0 text-brand-teal-strong"
                  aria-hidden="true"
                />
                <CardTitle>{t.medicineForm.sectionReviewTitle}</CardTitle>
              </div>
              <CardDescription className="mt-1">
                {t.medicineForm.sectionReviewDesc}
              </CardDescription>
            </div>

            {targetLanguages.length > 0 && (
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  {failedTargets.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTranslatingAny || isSubmitting}
                      onClick={() =>
                        void runTranslation(failedTargets, {
                          allowOverwriteManual: false,
                        })
                      }
                    >
                      <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.medicineForm.retryFailedButton}</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="teal"
                    size="sm"
                    disabled={isTranslatingAny || isSubmitting}
                    onClick={() =>
                      void runTranslation(targetLanguages, {
                        allowOverwriteManual: false,
                      })
                    }
                  >
                    {isTranslatingAny ? (
                      <>
                        <Loader2
                          className="size-3.5 shrink-0 animate-spin"
                          aria-hidden="true"
                        />
                        <span>{t.medicineForm.translatingButton}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{t.medicineForm.translateContentButton}</span>
                      </>
                    )}
                  </Button>
                </div>
              </CardAction>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-start text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.medicineForm.safetyNoticeTitle}</p>
                <p className="mt-0.5 opacity-90">{t.medicineForm.safetyNoticeDesc}</p>
              </div>
            </div>

            {serviceUnavailable && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-border bg-muted/60 px-4 py-3 text-start text-xs leading-relaxed text-foreground"
              >
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {t.medicineForm.serviceUnavailableBannerTitle}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {t.medicineForm.serviceUnavailableBannerDesc}
                  </p>
                </div>
              </div>
            )}

            {targetLanguages.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                {t.medicineForm.noTargetLanguagesNote}
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {targetLanguages.map((lang) => {
                  const status = reviewStatuses[lang];
                  const isActive = activeReviewTab === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setSelectedReviewTab(lang)}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-start transition-colors outline-none',
                        'focus-visible:ring-ring/40 focus-visible:ring-[3px]',
                        isActive
                          ? 'border-brand-teal bg-accent/45'
                          : 'border-border bg-muted/25 hover:bg-muted/45'
                      )}
                    >
                      <span className="text-sm font-medium text-foreground whitespace-nowrap">
                        {t.languageNames[lang]}
                      </span>
                      <Badge
                        variant={getStatusBadgeVariant(status)}
                        className="shrink-0 whitespace-nowrap"
                      >
                        {status === 'translating' && (
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                        )}
                        <span>{t.medicineForm.status[status]}</span>
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Language-Specific Medicine Content */}
        {targetLanguages.length > 0 && activeReviewTab && (
          <Card>
            <CardHeader className="border-b border-border">
              <div className="min-w-0 text-start">
                <CardTitle>{t.medicineForm.sectionLanguageContentTitle}</CardTitle>
                <CardDescription className="mt-1">
                  {t.medicineForm.sectionLanguageContentDesc}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              <Tabs
                value={activeReviewTab}
                onValueChange={(value) =>
                  setSelectedReviewTab(value as SupportedLanguage)
                }
              >
                <TabsList className="w-full">
                  {targetLanguages.map((lang) => {
                    const status = reviewStatuses[lang];
                    const langAudioStatus = audioMeta?.[lang]?.status;
                    const hasReadyAudio =
                      langAudioStatus === 'ready' ||
                      (!langAudioStatus && Boolean(audioFiles?.[lang]));

                    return (
                      <TabsTrigger key={lang} value={lang}>
                        <span>{t.languageNames[lang]}</span>
                        <Badge
                          variant={getStatusBadgeVariant(status)}
                          className="px-2 py-0 text-[10px]"
                        >
                          {status === 'translating' && (
                            <Loader2 className="size-2.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>{t.medicineForm.status[status]}</span>
                        </Badge>
                        {langAudioStatus === 'generating' ? (
                          <Loader2
                            className="size-3 shrink-0 animate-spin text-brand-teal-strong"
                            aria-hidden="true"
                          />
                        ) : langAudioStatus === 'failed' || langAudioStatus === 'outdated' ? (
                          <Badge
                            variant={getAudioStatusBadgeVariant(langAudioStatus)}
                            className="px-1.5 py-0 text-[10px]"
                          >
                            <Volume2 className="size-2.5" aria-hidden="true" />
                          </Badge>
                        ) : hasReadyAudio ? (
                          <Volume2
                            className="size-3.5 shrink-0 text-brand-teal-strong"
                            aria-hidden="true"
                          />
                        ) : null}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                {targetLanguages.map((lang) => {
                  const meta = LANGUAGE_META[lang];
                  const langName = t.languageNames[lang];
                  const status = reviewStatuses[lang];
                  const isTranslatingThis = status === 'translating';
                  const hasContent = hasTargetContent(lang);

                  return (
                    <TabsContent key={lang} value={lang} className="space-y-5 pt-2">
                      {/* Per-language review control bar */}
                      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2 text-start">
                          <Badge
                            variant={getStatusBadgeVariant(status)}
                            className="whitespace-nowrap"
                          >
                            {isTranslatingThis && (
                              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                            )}
                            <span>{t.medicineForm.status[status]}</span>
                          </Badge>

                          {manuallyEdited[lang] && (
                            <Badge variant="outline" className="whitespace-nowrap">
                              {t.medicineForm.manuallyEditedBadge}
                            </Badge>
                          )}

                          {meta.dir === 'rtl' && (
                            <span className="text-xs text-muted-foreground">
                              {t.medicineForm.rtlEnabledNote}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isTranslatingAny || isSubmitting}
                            onClick={() =>
                              void runTranslation([lang], {
                                allowOverwriteManual: true,
                              })
                            }
                          >
                            {status === 'failed' ? (
                              <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {status === 'failed'
                                ? t.medicineForm.retrySingleButton
                                : t.medicineForm.translateSingleButton}
                            </span>
                          </Button>

                          {status === 'approved' ? (
                            <Badge variant="success" className="h-8 px-3 whitespace-nowrap">
                              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>{t.medicineForm.approvedLabel}</span>
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={!hasContent || isTranslatingThis || isSubmitting}
                              onClick={() => handleApproveLanguage(lang)}
                            >
                              <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>{t.medicineForm.approveTranslationButton}</span>
                            </Button>
                          )}
                        </div>
                      </div>

                      {numericWarnings[lang] && (
                        <div
                          role="alert"
                          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-start text-xs leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100"
                        >
                          <AlertTriangle
                            className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">
                              {t.medicineForm.numericWarningTitle}
                            </p>
                            <p className="mt-0.5 opacity-90">
                              {t.medicineForm.numericWarningDesc}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="grid gap-4 md:grid-cols-2">
                        <FormField
                          control={form.control}
                          name={`translations.${lang}.name`}
                          render={({ field }) => (
                            <FormItem className="text-start md:col-span-2">
                              <FormLabel>
                                {t.medicineForm.translatedNameLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Input
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name={`translations.${lang}.usageInstructions`}
                          render={({ field }) => (
                            <FormItem className="text-start md:col-span-2">
                              <FormLabel>
                                {t.medicineForm.translatedUsageLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Textarea
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name={`translations.${lang}.description`}
                          render={({ field }) => (
                            <FormItem className="text-start">
                              <FormLabel>
                                {t.medicineForm.translatedDescriptionLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Textarea
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name={`translations.${lang}.indications`}
                          render={({ field }) => (
                            <FormItem className="text-start">
                              <FormLabel>
                                {t.medicineForm.translatedIndicationsLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Textarea
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name={`translations.${lang}.warnings`}
                          render={({ field }) => (
                            <FormItem className="text-start">
                              <FormLabel>
                                {t.medicineForm.translatedWarningsLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Textarea
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name={`translations.${lang}.sideEffects`}
                          render={({ field }) => (
                            <FormItem className="text-start">
                              <FormLabel>
                                {t.medicineForm.translatedSideEffectsLabel(langName)}
                              </FormLabel>
                              <FormControl>
                                <Textarea
                                  dir={meta.dir}
                                  disabled={isSubmitting || isTranslatingThis}
                                  {...field}
                                  onChange={(event) => {
                                    field.onChange(event);
                                    handleMarkTargetEdited(lang);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </TabsContent>
                  );
                })}
              </Tabs>
            </CardContent>
          </Card>
        )}

        {/* 5. Automatic Audio Status per Language */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="min-w-0 text-start">
              <div className="flex items-center gap-2">
                <Volume2
                  className="size-4 shrink-0 text-brand-teal-strong"
                  aria-hidden="true"
                />
                <CardTitle>{t.medicineForm.audioSectionTitle}</CardTitle>
              </div>
              <CardDescription className="mt-1">
                {t.medicineForm.audioSectionDesc}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            {mode === 'create' ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand-teal/20 bg-accent/35 px-4 py-3.5 text-start text-xs leading-relaxed text-foreground">
                <Volume2
                  className="size-4 shrink-0 text-brand-teal-strong"
                  aria-hidden="true"
                />
                <span>{t.medicineForm.audioAutoNotice}</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {orderedSupportedLanguages.map((lang) => {
                  const isApproved =
                    lang === sourceLanguage || reviewStatuses[lang] === 'approved';
                  return (
                    <MedicineAudioStatusPanel
                      key={lang}
                      variant="row"
                      language={lang}
                      audioMeta={audioMeta?.[lang]}
                      fallbackAudioUrl={audioFiles?.[lang]}
                      isApproved={isApproved}
                      onRetry={onRetryAudio}
                      isRetrying={retryingAudioLang === lang}
                    />
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 6. Medicine Image Management */}
        {onSelectImageFile && onRemoveImage && (
          <MedicineImageUploader
            imageUrl={imageUrl}
            stagedFile={stagedImageFile}
            onSelectFile={onSelectImageFile}
            onRemoveImage={onRemoveImage}
            isUploading={isUploadingImage}
            uploadProgress={imageUploadProgress}
            isRemoving={isRemovingImage}
            disabled={isSubmitting}
          />
        )}

        {/* 7. Save Actions */}
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-end">
          <Button asChild variant="outline" disabled={isSubmitting}>
            <Link href={cancelHref}>{t.common.cancel}</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting || isTranslatingAny}>
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
                <span>
                  {mode === 'create'
                    ? t.medicineForm.creatingButton
                    : t.medicineForm.savingChangesButton}
                </span>
              </>
            ) : (
              <>
                <Save className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  {mode === 'create'
                    ? t.medicineForm.createButton
                    : t.medicineForm.saveChangesButton}
                </span>
              </>
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
