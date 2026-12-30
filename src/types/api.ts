export interface ApiSuccessResponse<TData = unknown> {
  readonly success: true;
  readonly message: string;
  readonly data: TData;
}

export interface ApiFieldError {
  readonly field?: string;
  readonly path?: string;
  readonly message?: string;
}

export interface ApiErrorShape {
  message: string;
  status: number | null;
  code: string;
  details: unknown;
  isNetworkError: boolean;
  isTimeout: boolean;
  isCanceled: boolean;
}

export interface ApiRequestOptions {
  params?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface ScopedHttpClient {
  readonly basePrefix: string;
  buildPath: (subPath?: string) => string;
  get: <TResponse = unknown>(subPath?: string, options?: ApiRequestOptions) => Promise<TResponse>;
  post: <TResponse = unknown, TPayload = unknown>(
    subPath?: string,
    payload?: TPayload,
    options?: ApiRequestOptions
  ) => Promise<TResponse>;
  put: <TResponse = unknown, TPayload = unknown>(
    subPath?: string,
    payload?: TPayload,
    options?: ApiRequestOptions
  ) => Promise<TResponse>;
  patch: <TResponse = unknown, TPayload = unknown>(
    subPath?: string,
    payload?: TPayload,
    options?: ApiRequestOptions
  ) => Promise<TResponse>;
  delete: <TResponse = unknown>(
    subPath?: string,
    options?: ApiRequestOptions
  ) => Promise<TResponse>;
}
