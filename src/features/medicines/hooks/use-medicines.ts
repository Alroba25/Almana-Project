'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { useAdminLocale } from '@/context/admin-locale-context';
import { analyticsKeys } from '@/features/analytics/query-keys';
import { isApiError } from '@/lib/api-error';
import { notifyError, notifySuccess } from '@/lib/toast';
import { medicinesService } from '@/services/medicines.service';
import { publicMedicinesService } from '@/services/public-medicines.service';
import type {
  CreateMedicinePayload,
  ListMedicinesParams,
  UpdateMedicinePayload,
} from '@/types/medicine';
import { medicinesKeys } from '../query-keys';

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
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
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
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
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
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: (lang: SupportedLanguage) => medicinesService.retryAudio(id, lang),
    onSuccess: ({ medicine, language }) => {
      queryClient.setQueryData(medicinesKeys.detail(id), medicine);
      void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
      notifySuccess(
        t.toasts.audioRetryStartedTitle,
        t.toasts.audioRetryStartedDesc(t.languageNames[language])
      );
    },
    onError: (error) => {
      notifyError(error, t.toasts.audioRetryError);
    },
  });
}

export function usePublicMedicine(qrToken: string, language: SupportedLanguage) {
  return useQuery({
    queryKey: [...medicinesKeys.publicByToken(qrToken), language] as const,
    queryFn: ({ signal }) => publicMedicinesService.getByQrToken(qrToken, language, signal),
    enabled: Boolean(qrToken),
    staleTime: 2 * 60_000,
    refetchInterval: (query) => {
      return query.state.data?.audioStatus === 'generating' ? 5000 : false;
    },
    retry: (failureCount, error) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
