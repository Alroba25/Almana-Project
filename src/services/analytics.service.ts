import { API_PREFIXES } from '@/constants/api';
import type { AnalyticsResponseData } from '@/types/analytics';
import type { ApiSuccessResponse } from '@/types/api';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.ADMIN_ANALYTICS);

export const analyticsService = {
  basePath: API_PREFIXES.ADMIN_ANALYTICS,
  client,

  async getOverview(limit = 10, signal?: AbortSignal): Promise<AnalyticsResponseData> {
    const response = await client.get<ApiSuccessResponse<AnalyticsResponseData>>('/', {
      params: { limit },
      signal,
    });
    return response.data;
  },
} as const;
