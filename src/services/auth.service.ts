import { API_PREFIXES } from '@/constants/api';
import type { ApiSuccessResponse } from '@/types/api';
import type { AdminUser, AuthAdminResponseData, LoginPayload } from '@/types/auth';
import { createScopedHttpClient } from './http';

const client = createScopedHttpClient(API_PREFIXES.ADMIN_AUTH);

export const authService = {
  basePath: API_PREFIXES.ADMIN_AUTH,
  client,

  async login(payload: LoginPayload): Promise<AdminUser> {
    const response = await client.post<ApiSuccessResponse<AuthAdminResponseData>, LoginPayload>(
      '/login',
      payload
    );
    return response.data.admin;
  },

  async logout(): Promise<void> {
    await client.post<ApiSuccessResponse<Record<string, never>>>('/logout');
  },

  async getMe(signal?: AbortSignal): Promise<AdminUser> {
    const response = await client.get<ApiSuccessResponse<AuthAdminResponseData>>('/me', {
      signal,
    });
    return response.data.admin;
  },
} as const;
