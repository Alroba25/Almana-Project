import { API_PREFIXES } from '@/constants/api';
import type { SupportedLanguage } from '@/constants/languages';
import { publicApiClient } from '@/lib/api-client';
import type { ApiSuccessResponse } from '@/types/api';
import type {
  PublicFeedbackSummary,
  SubmitPublicFeedbackPayload,
  SubmitPublicFeedbackResponseData,
} from '@/types/feedback';
import type { PublicMedicineResponseData } from '@/types/medicine';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.PUBLIC_MEDICINES, publicApiClient);

export const publicMedicinesService = {
  basePath: API_PREFIXES.PUBLIC_MEDICINES,
  client,

  async getByQrToken(
    qrToken: string,
    lang: SupportedLanguage = 'en',
    signal?: AbortSignal
  ): Promise<PublicMedicineResponseData> {
    const normalizedToken = qrToken.trim();
    const response = await client.get<ApiSuccessResponse<PublicMedicineResponseData>>(
      `/${encodeURIComponent(normalizedToken)}`,
      {
        params: { lang },
        signal,
      }
    );
    return response.data;
  },

  async submitFeedback(
    qrToken: string,
    payload: SubmitPublicFeedbackPayload
  ): Promise<SubmitPublicFeedbackResponseData> {
    const normalizedToken = qrToken.trim();
    const response = await client.post<
      ApiSuccessResponse<SubmitPublicFeedbackResponseData>
    >(`/${encodeURIComponent(normalizedToken)}/feedback`, payload);
    return response.data;
  },

  async getFeedbackSummary(
    qrToken: string,
    signal?: AbortSignal
  ): Promise<PublicFeedbackSummary> {
    const normalizedToken = qrToken.trim();
    const response = await client.get<ApiSuccessResponse<PublicFeedbackSummary>>(
      `/${encodeURIComponent(normalizedToken)}/feedback/summary`,
      { signal }
    );
    return response.data;
  },
} as const;
