import { API_PREFIXES } from '@/constants/api';
import type { ApiSuccessResponse } from '@/types/api';
import type {
  FeedbackStatus,
  ListAdminFeedbackParams,
  ListAdminFeedbackResponseData,
  UpdateFeedbackStatusResponseData,
} from '@/types/feedback';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.ADMIN_FEEDBACK);

export const feedbackService = {
  basePath: API_PREFIXES.ADMIN_FEEDBACK,
  client,

  async list(
    params?: ListAdminFeedbackParams,
    signal?: AbortSignal
  ): Promise<ListAdminFeedbackResponseData> {
    const queryParams: Record<string, string | number | boolean | undefined> | undefined =
      params
        ? {
            rating: params.rating,
            medicineId: params.medicineId,
            status: params.status,
            language: params.language,
            page: params.page,
            limit: params.limit,
          }
        : undefined;

    const response = await client.get<
      ApiSuccessResponse<ListAdminFeedbackResponseData>
    >('/', {
      params: queryParams,
      signal,
    });
    return response.data;
  },

  async updateStatus(
    id: string,
    status: FeedbackStatus
  ): Promise<UpdateFeedbackStatusResponseData> {
    const response = await client.patch<
      ApiSuccessResponse<UpdateFeedbackStatusResponseData>
    >(`/${encodeURIComponent(id)}/status`, { status });
    return response.data;
  },
} as const;
