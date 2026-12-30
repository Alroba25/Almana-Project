import { API_PREFIXES } from '@/constants/api';
import type { SupportedLanguage } from '@/constants/languages';
import { apiClient } from '@/lib/api-client';
import type { ApiSuccessResponse } from '@/types/api';
import type {
  AdminMedicine,
  CreateMedicinePayload,
  CreateMedicineResponseData,
  DeleteMedicineResponseData,
  ListMedicinesParams,
  ListMedicinesResponseData,
  MedicineDetailResponseData,
  MedicineQrResponseData,
  RetryMedicineAudioResponseData,
  UpdateMedicinePayload,
  UploadMedicineImageResponseData,
} from '@/types/medicine';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.ADMIN_MEDICINES);

export const medicinesService = {
  basePath: API_PREFIXES.ADMIN_MEDICINES,
  client,

  async list(
    params: ListMedicinesParams = {},
    signal?: AbortSignal
  ): Promise<ListMedicinesResponseData> {
    const cleanParams: Record<string, string | undefined> = {};
    if (params.search && params.search.trim().length > 0) {
      cleanParams.search = params.search.trim();
    }
    if (params.isActive === 'true' || params.isActive === 'false') {
      cleanParams.isActive = params.isActive;
    }

    const response = await client.get<ApiSuccessResponse<ListMedicinesResponseData>>('/', {
      params: cleanParams,
      signal,
    });
    return response.data;
  },

  async getById(id: string, signal?: AbortSignal): Promise<AdminMedicine> {
    const response = await client.get<ApiSuccessResponse<MedicineDetailResponseData>>(
      `/${encodeURIComponent(id)}`,
      { signal }
    );
    return response.data.medicine;
  },

  async create(payload: CreateMedicinePayload): Promise<CreateMedicineResponseData> {
    const response = await client.post<
      ApiSuccessResponse<CreateMedicineResponseData>,
      CreateMedicinePayload
    >('/', payload);
    return response.data;
  },

  async update(id: string, payload: UpdateMedicinePayload): Promise<AdminMedicine> {
    const response = await client.put<
      ApiSuccessResponse<MedicineDetailResponseData>,
      UpdateMedicinePayload
    >(`/${encodeURIComponent(id)}`, payload);
    return response.data.medicine;
  },

  async remove(id: string): Promise<DeleteMedicineResponseData> {
    const response = await client.delete<ApiSuccessResponse<DeleteMedicineResponseData>>(
      `/${encodeURIComponent(id)}`
    );
    return response.data;
  },

  async getQr(id: string, signal?: AbortSignal): Promise<MedicineQrResponseData> {
    const response = await client.get<ApiSuccessResponse<MedicineQrResponseData>>(
      `/${encodeURIComponent(id)}/qr`,
      { signal }
    );
    return response.data;
  },

  async uploadImage(
    id: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<UploadMedicineImageResponseData> {
    const formData = new FormData();
    formData.append('image', file);

    const response = await apiClient.post<
      ApiSuccessResponse<UploadMedicineImageResponseData>
    >(client.buildPath(`/${encodeURIComponent(id)}/image`), formData, {
      onUploadProgress: (progressEvent) => {
        if (!onProgress) return;
        const total = progressEvent.total ?? file.size;
        if (total > 0) {
          const percent = Math.min(100, Math.round((progressEvent.loaded / total) * 100));
          onProgress(percent);
        }
      },
    });
    return response.data.data;
  },

  async deleteImage(id: string): Promise<AdminMedicine> {
    const response = await client.delete<ApiSuccessResponse<MedicineDetailResponseData>>(
      `/${encodeURIComponent(id)}/image`
    );
    return response.data.medicine;
  },

  async retryAudio(
    id: string,
    lang: SupportedLanguage
  ): Promise<RetryMedicineAudioResponseData> {
    const response = await client.post<ApiSuccessResponse<RetryMedicineAudioResponseData>>(
      `/${encodeURIComponent(id)}/audio/${encodeURIComponent(lang)}/retry`
    );
    return response.data;
  },
} as const;
