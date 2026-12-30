import type { InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_API_TIMEOUT_MS, PUBLIC_PROXY_BASE_URL } from '@/constants/api';
import { SUPPORTED_LANGUAGES } from '@/constants/languages';
import { publicApiClient, setUnauthorizedHandler } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { publicMedicinesService } from '../public-medicines.service';

const SAMPLE_PUBLIC_MEDICINE = {
  id: 'med-1',
  qrToken: 'PyY5V-_5wlSbGiFjnMy6yg',
  language: 'en' as const,
  supportedLanguages: ['en', 'ar', 'ku', 'hi'] as const,
  imageUrl: null,
  medicine: {
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin',
    description: 'Antibiotic capsule.',
    indications: 'Bacterial infections.',
    warnings: 'Complete the full course.',
    sideEffects: 'Mild stomach upset.',
    usageInstructions: 'Take 1 capsule every 8 hours.',
  },
  audioUrl: null,
  audioStatus: 'not_generated' as const,
  availableAudioLanguages: [],
};

describe('publicMedicinesService — Credential-Free Same-Origin Client', () => {
  const originalAdapter = publicApiClient.defaults.adapter;

  afterEach(() => {
    publicApiClient.defaults.adapter = originalAdapter;
    setUnauthorizedHandler(null);
  });

  it('configures publicApiClient for same-origin credential-free mobile-compatible requests', () => {
    expect(publicApiClient.defaults.baseURL).toBe(PUBLIC_PROXY_BASE_URL);
    expect(publicApiClient.defaults.baseURL).toBe('/api');
    expect(publicApiClient.defaults.withCredentials).toBe(false);
    expect(publicApiClient.defaults.timeout).toBe(PUBLIC_API_TIMEOUT_MS);
    expect(publicApiClient.defaults.timeout).toBeGreaterThanOrEqual(45_000);
  });

  it('constructs exact same-origin URLs for all 4 patient languages without credentials or forced Content-Type on GET', async () => {
    const capturedConfigs: InternalAxiosRequestConfig[] = [];

    publicApiClient.defaults.adapter = async (config) => {
      capturedConfigs.push(config);
      const lang = (config.params as { lang?: string } | undefined)?.lang ?? 'en';
      return {
        data: {
          success: true,
          message: 'Medicine information retrieved successfully',
          data: {
            ...SAMPLE_PUBLIC_MEDICINE,
            language: lang,
          },
        },
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json' },
        config,
      };
    };

    for (const lang of SUPPORTED_LANGUAGES) {
      const result = await publicMedicinesService.getByQrToken(
        '  PyY5V-_5wlSbGiFjnMy6yg  ',
        lang
      );
      expect(result.language).toBe(lang);
      expect(result.medicine.name).toBe('Amoxicillin 500mg');
    }

    expect(capturedConfigs).toHaveLength(SUPPORTED_LANGUAGES.length);
    capturedConfigs.forEach((cfg, index) => {
      expect(cfg.baseURL).toBe('/api');
      expect(cfg.url).toBe('/public/medicines/PyY5V-_5wlSbGiFjnMy6yg');
      expect(cfg.params).toEqual({ lang: SUPPORTED_LANGUAGES[index] });
      expect(cfg.withCredentials).toBe(false);
      expect(cfg.headers.get('Content-Type')).toBeUndefined();
    });
  });

  it('submits public patient feedback without credentials', async () => {
    let capturedConfig: InternalAxiosRequestConfig | null = null;

    publicApiClient.defaults.adapter = async (config) => {
      capturedConfig = config;
      return {
        data: {
          success: true,
          message: 'Feedback submitted',
          data: {
            feedback: {
              id: 'fb-1',
              rating: 5,
              comment: 'Clear instructions',
              language: 'ar',
              createdAt: '2026-12-30T12:00:00.000Z',
            },
          },
        },
        status: 201,
        statusText: 'Created',
        headers: { 'content-type': 'application/json' },
        config,
      };
    };

    const result = await publicMedicinesService.submitFeedback('PyY5V-_5wlSbGiFjnMy6yg', {
      rating: 5,
      comment: 'Clear instructions',
      language: 'ar',
    });

    expect(result.feedback.rating).toBe(5);
    expect(capturedConfig).not.toBeNull();
    expect(capturedConfig!.url).toBe('/public/medicines/PyY5V-_5wlSbGiFjnMy6yg/feedback');
    expect(capturedConfig!.withCredentials).toBe(false);
  });

  it('normalizes network failures cleanly and never invokes admin unauthorizedHandler', async () => {
    const adminUnauthorizedSpy = vi.fn();
    setUnauthorizedHandler(adminUnauthorizedSpy);

    publicApiClient.defaults.adapter = async (config) => {
      const axiosNetworkError = Object.assign(new Error('Network Error'), {
        isAxiosError: true,
        code: 'ERR_NETWORK',
        config,
      });
      throw axiosNetworkError;
    };

    await expect(
      publicMedicinesService.getByQrToken('PyY5V-_5wlSbGiFjnMy6yg', 'en')
    ).rejects.toSatisfy((error: unknown) => {
      return isApiError(error) && error.isNetworkError && error.status === null;
    });

    expect(adminUnauthorizedSpy).not.toHaveBeenCalled();

    // Even a hypothetical 401 on publicApiClient must never trigger admin session handlers
    publicApiClient.defaults.adapter = async (config) => {
      const axios401 = Object.assign(new Error('Unauthorized'), {
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: 'Unauthorized' } },
      });
      throw axios401;
    };

    await expect(
      publicMedicinesService.getByQrToken('PyY5V-_5wlSbGiFjnMy6yg', 'en')
    ).rejects.toSatisfy((error: unknown) => isApiError(error) && error.status === 401);

    expect(adminUnauthorizedSpy).not.toHaveBeenCalled();
  });
});
