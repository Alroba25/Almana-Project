import { API_PREFIXES } from '@/constants/api';
import type { SupportedLanguage } from '@/constants/languages';
import type { ApiSuccessResponse } from '@/types/api';
import type {
  PublicFeedbackSummary,
  SubmitPublicFeedbackPayload,
  SubmitPublicFeedbackResponseData,
} from '@/types/feedback';
import type { PublicMedicineResponseData } from '@/types/medicine';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.PUBLIC_MEDICINES);

export const publicMedicinesService = {
  basePath: API_PREFIXES.PUBLIC_MEDICINES,
  client,

  async getByQrToken(
    qrToken: string,
    lang: SupportedLanguage = 'en',
    signal?: AbortSignal
  ): Promise<PublicMedicineResponseData> {
    const response = await client.get<ApiSuccessResponse<PublicMedicineResponseData>>(
      `/${encodeURIComponent(qrToken)}`,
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
    const response = await client.post<
      ApiSuccessResponse<SubmitPublicFeedbackResponseData>
    >(`/${encodeURIComponent(qrToken)}/feedback`, payload);
    return response.data;
  },

  async getFeedbackSummary(
    qrToken: string,
    signal?: AbortSignal
  ): Promise<PublicFeedbackSummary> {
    const response = await client.get<ApiSuccessResponse<PublicFeedbackSummary>>(
      `/${encodeURIComponent(qrToken)}/feedback/summary`,
      { signal }
    );
    return response.data;
  },
} as const;
