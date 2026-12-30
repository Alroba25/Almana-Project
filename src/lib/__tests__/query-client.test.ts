import { describe, expect, it } from 'vitest';
import { ApiError } from '../api-error';
import { createQueryClient } from '../query-client';

describe('QueryClient — Safe Retry Policy', () => {
  it('never retries client errors including 429 rate-limit responses and bounds transient 5xx retries', () => {
    const client = createQueryClient();
    const retry = client.getDefaultOptions().queries?.retry;
    expect(typeof retry).toBe('function');

    const retryFn = retry as (failureCount: number, error: unknown) => boolean;

    for (const status of [400, 401, 403, 404, 409, 422, 429]) {
      expect(retryFn(0, new ApiError({ status }))).toBe(false);
    }

    // Transient server error retries at most twice
    expect(retryFn(0, new ApiError({ status: 503 }))).toBe(true);
    expect(retryFn(1, new ApiError({ status: 503 }))).toBe(true);
    expect(retryFn(2, new ApiError({ status: 503 }))).toBe(false);

    // Mutations must never auto-retry non-idempotent requests
    expect(client.getDefaultOptions().mutations?.retry).toBe(false);
  });
});
