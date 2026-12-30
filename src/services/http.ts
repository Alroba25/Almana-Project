import type { AxiosInstance } from 'axios';
import { apiClient } from '@/lib/api-client';
import type { ApiRequestOptions, ScopedHttpClient } from '@/types/api';

function joinEndpointPath(basePrefix: string, subPath = ''): string {
  const cleanBase = `/${basePrefix.replace(/^\/+|\/+$/g, '')}`;
  const cleanSub = subPath.replace(/^\/+/, '');
  return cleanSub ? `${cleanBase}/${cleanSub}` : cleanBase;
}

/**
 * Creates a type-safe HTTP client bound strictly to a confirmed backend API prefix.
 * Intentionally avoids inventing backend sub-routes or response shapes.
 */
export function createScopedHttpClient(
  basePrefix: string,
  httpClient: AxiosInstance = apiClient
): ScopedHttpClient {
  return {
    basePrefix,

    buildPath(subPath = ''): string {
      return joinEndpointPath(basePrefix, subPath);
    },

    async get<TResponse = unknown>(
      subPath = '',
      options: ApiRequestOptions = {}
    ): Promise<TResponse> {
      const response = await httpClient.get<TResponse>(
        joinEndpointPath(basePrefix, subPath),
        options
      );
      return response.data;
    },

    async post<TResponse = unknown, TPayload = unknown>(
      subPath = '',
      payload?: TPayload,
      options: ApiRequestOptions = {}
    ): Promise<TResponse> {
      const response = await httpClient.post<TResponse>(
        joinEndpointPath(basePrefix, subPath),
        payload,
        options
      );
      return response.data;
    },

    async put<TResponse = unknown, TPayload = unknown>(
      subPath = '',
      payload?: TPayload,
      options: ApiRequestOptions = {}
    ): Promise<TResponse> {
      const response = await httpClient.put<TResponse>(
        joinEndpointPath(basePrefix, subPath),
        payload,
        options
      );
      return response.data;
    },

    async patch<TResponse = unknown, TPayload = unknown>(
      subPath = '',
      payload?: TPayload,
      options: ApiRequestOptions = {}
    ): Promise<TResponse> {
      const response = await httpClient.patch<TResponse>(
        joinEndpointPath(basePrefix, subPath),
        payload,
        options
      );
      return response.data;
    },

    async delete<TResponse = unknown>(
      subPath = '',
      options: ApiRequestOptions = {}
    ): Promise<TResponse> {
      const response = await httpClient.delete<TResponse>(
        joinEndpointPath(basePrefix, subPath),
        options
      );
      return response.data;
    },
  };
}
