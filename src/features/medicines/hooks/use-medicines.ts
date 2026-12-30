'use client';

import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { useAdminLocale } from '@/context/admin-locale-context';
import { analyticsKeys } from '@/features/analytics/query-keys';
import { isApiError } from '@/lib/api-error';
import {
  resolveAudioMetaError,
  resolveAudioRequestError,
} from '@/lib/audio-error';
import {
  dismissToast,
  notifyError,
  notifyLoading,
  notifySuccess,
} from '@/lib/toast';
import { medicinesService } from '@/services/medicines.service';
import { publicMedicinesService } from '@/services/public-medicines.service';
import type {
  AdminMedicine,
  AudioGenerationStatus,
  CreateMedicinePayload,
  ListMedicinesParams,
  PublicMedicineResponseData,
  UpdateMedicinePayload,
} from '@/types/medicine';
import { medicinesKeys } from '../query-keys';

export const AUDIO_QUOTA_TOAST_ID = 'medicine-audio-quota-exhausted';

export function getAudioToastId(medicineId: string, lang: SupportedLanguage): string {
  return `medicine-audio-${medicineId}-${lang}`;
}

export function useMedicinesList(params: ListMedicinesParams = {}) {
  return useQuery({
    queryKey: medicinesKeys.list({
      search: params.search,
      isActive: params.isActive,
    }),
    queryFn: ({ signal }) => medicinesService.list(params, signal),
  });
}

export function useMedicineDetail(
  id: string,
  options?: { enabled?: boolean; pollAudio?: boolean }
) {
  const isEnabled = (options?.enabled ?? true) && Boolean(id);
  const pollAudio = options?.pollAudio ?? true;

  return useQuery({
    queryKey: medicinesKeys.detail(id),
    queryFn: ({ signal }) => medicinesService.getById(id, signal),
    enabled: isEnabled,
    refetchInterval: (query) => {
      if (!pollAudio) return false;
      const data = query.state.data;
      if (!data?.audioMeta) return false;
      const hasGenerating = SUPPORTED_LANGUAGES.some(
        (lang) => data.audioMeta?.[lang]?.status === 'generating'
      );
      return hasGenerating ? 4000 : false;
    },
    retry: (failureCount, error) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useMedicineQr(id: string) {
  return useQuery({
    queryKey: medicinesKeys.qr(id),
    queryFn: ({ signal }) => medicinesService.getQr(id, signal),
    enabled: Boolean(id),
    retry: (failureCount, error) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useCreateMedicineMutation() {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: (payload: CreateMedicinePayload) => medicinesService.create(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(medicinesKeys.detail(data.medicine.id), data.medicine);
      void queryClient
        .invalidateQueries({ queryKey: medicinesKeys.lists() })
        .catch(() => undefined);
      void queryClient
        .invalidateQueries({ queryKey: analyticsKeys.all })
        .catch(() => undefined);
      notifySuccess(
        t.toasts.medicineAddedTitle,
        t.toasts.medicineAddedDesc(data.medicine.name)
      );
    },
    onError: (error) => {
      notifyError(error, t.toasts.medicineSaveError);
    },
  });
}

export function useUpdateMedicineMutation(id: string) {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: (payload: UpdateMedicinePayload) => medicinesService.update(id, payload),
    onSuccess: (medicine) => {
      queryClient.setQueryData(medicinesKeys.detail(id), medicine);
      void queryClient
        .invalidateQueries({ queryKey: medicinesKeys.lists() })
        .catch(() => undefined);
      void queryClient
        .invalidateQueries({ queryKey: analyticsKeys.all })
        .catch(() => undefined);
      notifySuccess(
        t.toasts.medicineUpdatedTitle,
        t.toasts.medicineUpdatedDesc(medicine.name)
      );
    },
    onError: (error) => {
      notifyError(error, t.toasts.medicineUpdateError);
    },
  });
}

export function useDeleteMedicineMutation() {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: (id: string) => medicinesService.remove(id),
    onSuccess: ({ id }) => {
      queryClient.removeQueries({ queryKey: medicinesKeys.detail(id) });
      queryClient.removeQueries({ queryKey: medicinesKeys.qr(id) });
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
      notifySuccess(t.toasts.medicineDeletedTitle, t.toasts.medicineDeletedDesc);
    },
    onError: (error) => {
      notifyError(error, t.toasts.medicineDeleteError);
    },
  });
}

export function useUploadMedicineImageMutation(id: string) {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress?: (percent: number) => void;
    }) => medicinesService.uploadImage(id, file, onProgress),
    onSuccess: ({ medicine }) => {
      queryClient.setQueryData(medicinesKeys.detail(id), medicine);
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      notifySuccess(t.toasts.imageUploadedTitle, t.toasts.imageUploadedDesc);
    },
    onError: (error) => {
      notifyError(error, t.toasts.imageUploadError);
    },
  });
}

export function useDeleteMedicineImageMutation(id: string) {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: () => medicinesService.deleteImage(id),
    onSuccess: (medicine) => {
      queryClient.setQueryData(medicinesKeys.detail(id), medicine);
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      notifySuccess(t.toasts.imageRemovedTitle, t.toasts.imageRemovedDesc);
    },
    onError: (error) => {
      notifyError(error, t.toasts.imageRemoveError);
    },
  });
}

export function useRetryMedicineAudioMutation(id: string) {
  const queryClient = useQueryClient();
  const { locale, t } = useAdminLocale();

  return useMutation({
    mutationFn: (lang: SupportedLanguage) => medicinesService.retryAudio(id, lang),
    onMutate: (lang) => {
      const toastId = getAudioToastId(id, lang);
      notifyLoading(t.toasts.audioGeneratingLoading(t.languageNames[lang]), undefined, {
        id: toastId,
      });
      return { toastId };
    },
    onSuccess: ({ medicine, language }) => {
      const toastId = getAudioToastId(id, language);
      queryClient.setQueryData(medicinesKeys.detail(id), medicine);
      void queryClient
        .invalidateQueries({ queryKey: medicinesKeys.lists() })
        .catch(() => undefined);

      const entry = medicine.audioMeta?.[language];
      if (entry?.status === 'ready') {
        notifySuccess(
          t.toasts.audioGeneratedTitle,
          t.toasts.audioGeneratedDesc(t.languageNames[language]),
          { id: toastId }
        );
      } else if (entry?.status === 'failed') {
        const resolved = resolveAudioMetaError(entry, t, locale);
        if (resolved.kind === 'quota_exhausted') {
          dismissToast(toastId);
          notifyError(resolved.message, t.toasts.audioRetryError, {
            id: AUDIO_QUOTA_TOAST_ID,
          });
        } else {
          notifyError(resolved.message, t.toasts.audioRetryError, { id: toastId });
        }
      }
      // When status is 'generating', keep the loading toast active until background
      // polling detects completion or failure via useAudioGenerationNotifications.
    },
    onError: (error, lang) => {
      const toastId = getAudioToastId(id, lang);
      const resolved = resolveAudioRequestError(error, t, locale);
      if (resolved.kind === 'quota_exhausted') {
        dismissToast(toastId);
        notifyError(resolved.message, t.toasts.audioRetryError, {
          id: AUDIO_QUOTA_TOAST_ID,
        });
      } else {
        notifyError(resolved.message, t.toasts.audioRetryError, { id: toastId });
      }
    },
  });
}

function snapshotAudioStatuses(
  medicine: AdminMedicine
): Record<SupportedLanguage, AudioGenerationStatus> {
  return {
    en: medicine.audioMeta?.en?.status ?? 'not_generated',
    ar: medicine.audioMeta?.ar?.status ?? 'not_generated',
    ku: medicine.audioMeta?.ku?.status ?? 'not_generated',
    hi: medicine.audioMeta?.hi?.status ?? 'not_generated',
  };
}

/**
 * Watches polled `medicine.audioMeta` transitions (`generating` -> `ready` / `failed`)
 * and emits at most one deduplicated localized toast per outcome.
 */
export function useAudioGenerationNotifications(
  medicine: AdminMedicine | undefined
): void {
  const { locale, t } = useAdminLocale();
  const prevMedicineIdRef = useRef<string | null>(null);
  const prevStatusesRef = useRef<Record<SupportedLanguage, AudioGenerationStatus> | null>(
    null
  );
  const notifiedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!medicine) {
      return;
    }

    const currentStatuses = snapshotAudioStatuses(medicine);

    // Seed baseline on initial load or when navigating to a different medicine
    if (prevMedicineIdRef.current !== medicine.id || !prevStatusesRef.current) {
      prevMedicineIdRef.current = medicine.id;
      prevStatusesRef.current = currentStatuses;
      return;
    }

    const prevStatuses = prevStatusesRef.current;

    for (const lang of SUPPORTED_LANGUAGES) {
      const prevStatus = prevStatuses[lang];
      const nextStatus = currentStatuses[lang];
      const entry = medicine.audioMeta?.[lang];
      const toastId = getAudioToastId(medicine.id, lang);

      // Reset deduplication keys whenever a new generation run starts for this language
      if (prevStatus !== 'generating' && nextStatus === 'generating') {
        for (const existingKey of Array.from(notifiedKeysRef.current)) {
          if (
            existingKey.startsWith(`${medicine.id}:${lang}:`) ||
            existingKey.startsWith(`${medicine.id}:quota:`)
          ) {
            notifiedKeysRef.current.delete(existingKey);
          }
        }
        continue;
      }

      if (prevStatus === 'generating' && nextStatus === 'ready') {
        const key = `${medicine.id}:${lang}:ready:${entry?.generatedAt ?? entry?.url ?? 'done'}`;
        if (!notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          notifySuccess(
            t.toasts.audioGeneratedTitle,
            t.toasts.audioGeneratedDesc(t.languageNames[lang]),
            { id: toastId }
          );
        }
      } else if (prevStatus === 'generating' && nextStatus === 'failed') {
        const resolved = resolveAudioMetaError(entry, t, locale);
        if (resolved.kind === 'quota_exhausted') {
          dismissToast(toastId);
          const quotaKey = `${medicine.id}:quota:${entry?.retryAfter ?? 'default'}`;
          if (!notifiedKeysRef.current.has(quotaKey)) {
            notifiedKeysRef.current.add(quotaKey);
            notifyError(resolved.message, t.toasts.audioRetryError, {
              id: AUDIO_QUOTA_TOAST_ID,
            });
          }
        } else {
          const failKey = `${medicine.id}:${lang}:failed:${entry?.errorCode ?? 'generic'}`;
          if (!notifiedKeysRef.current.has(failKey)) {
            notifiedKeysRef.current.add(failKey);
            notifyError(resolved.message, t.toasts.audioRetryError, { id: toastId });
          }
        }
      }
    }

    prevStatusesRef.current = currentStatuses;
  }, [medicine, locale, t]);
}

const PUBLIC_NON_RETRYABLE_STATUSES = new Set([400, 403, 404, 429]);

export function usePublicMedicine(
  qrToken: string,
  language: SupportedLanguage,
  initialData?: PublicMedicineResponseData
) {
  const normalizedToken = qrToken.trim();
  const matchingInitialData =
    initialData && initialData.language === language ? initialData : undefined;

  return useQuery({
    queryKey: [...medicinesKeys.publicByToken(normalizedToken), language] as const,
    queryFn: ({ signal }) =>
      publicMedicinesService.getByQrToken(normalizedToken, language, signal),
    initialData: matchingInitialData,
    enabled: Boolean(normalizedToken),
    networkMode: 'always',
    staleTime: 2 * 60_000,
    refetchInterval: (query) => {
      return query.state.data?.audioStatus === 'generating' ? 5000 : false;
    },
    retry: (failureCount, error) => {
      if (isApiError(error)) {
        if (error.isCanceled) return false;
        if (error.status !== null && PUBLIC_NON_RETRYABLE_STATUSES.has(error.status)) {
          return false;
        }
      }
      return failureCount < 2;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 4000),
  });
}
