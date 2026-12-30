import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminLocaleProvider } from '@/context/admin-locale-context';
import type { AdminLocale } from '@/i18n';
import { ApiError } from '@/lib/api-error';
import { medicinesService } from '@/services/medicines.service';
import { translationService } from '@/services/translation.service';
import type { AdminMedicine, MedicineAudioMetaEntry } from '@/types/medicine';
import { MedicineEditView } from '../../components/medicine-edit-view';
import {
  AUDIO_QUOTA_TOAST_ID,
  getAudioToastId,
  useAudioGenerationNotifications,
  useRetryMedicineAudioMutation,
  useUpdateMedicineMutation,
} from '../use-medicines';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(() => 'toast-id'),
    error: vi.fn(() => 'toast-id'),
    warning: vi.fn(() => 'toast-id'),
    loading: vi.fn(() => 'toast-id'),
    dismiss: vi.fn(),
  },
}));

vi.mock('@/services/medicines.service', () => ({
  medicinesService: {
    getById: vi.fn(),
    retryAudio: vi.fn(),
    update: vi.fn(),
    list: vi.fn(),
    uploadImage: vi.fn(),
    deleteImage: vi.fn(),
  },
}));

vi.mock('@/services/translation.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/translation.service')>();
  return {
    ...actual,
    translationService: {
      translateMedicine: vi.fn(),
    },
  };
});

const mockedGetById = vi.mocked(medicinesService.getById);
const mockedRetryAudio = vi.mocked(medicinesService.retryAudio);
const mockedUpdateMedicine = vi.mocked(medicinesService.update);
const mockedTranslateMedicine = vi.mocked(translationService.translateMedicine);

function makeAudioEntry(
  language: 'en' | 'ar' | 'ku' | 'hi',
  overrides: Partial<MedicineAudioMetaEntry> = {}
): MedicineAudioMetaEntry {
  return {
    url: null,
    publicId: null,
    language,
    generatedAt: null,
    contentHash: null,
    status: 'not_generated',
    errorCode: null,
    retryAfter: null,
    ...overrides,
  };
}

function makeMedicine(
  audioOverrides: Partial<Record<'en' | 'ar' | 'ku' | 'hi', Partial<MedicineAudioMetaEntry>>> = {}
): AdminMedicine {
  return {
    id: 'med-42',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin',
    description: 'Antibiotic',
    indications: 'Infections',
    warnings: 'Allergy warning',
    sideEffects: 'Mild nausea',
    usageInstructions: '1 capsule every 8 hours',
    image: null,
    sourceLanguage: 'en',
    supportedLanguages: ['en', 'ar', 'ku', 'hi'],
    translationStatus: {
      en: 'approved',
      ar: 'approved',
      ku: 'approved',
      hi: 'approved',
    },
    translations: {
      en: {
        name: 'Amoxicillin 500mg',
        description: 'Antibiotic',
        indications: 'Infections',
        warnings: 'Allergy warning',
        sideEffects: 'Mild nausea',
        usageInstructions: '1 capsule every 8 hours',
      },
      ar: {
        name: 'أموكسيسيلين 500 ملغ',
        description: 'مضاد حيوي',
        indications: 'الالتهابات',
        warnings: 'تحذير حساسية',
        sideEffects: 'غثيان خفيف',
        usageInstructions: 'كبسولة كل 8 ساعات',
      },
      ku: {
        name: 'ئەمۆکسیسیلین 500mg',
        description: '',
        indications: '',
        warnings: '',
        sideEffects: '',
        usageInstructions: '',
      },
      hi: {
        name: 'एमोक्सिसिलिन 500mg',
        description: '',
        indications: '',
        warnings: '',
        sideEffects: '',
        usageInstructions: '',
      },
    },
    audioFiles: { en: null, ar: null, ku: null, hi: null },
    audioMeta: {
      en: makeAudioEntry('en', audioOverrides.en),
      ar: makeAudioEntry('ar', audioOverrides.ar),
      ku: makeAudioEntry('ku', audioOverrides.ku),
      hi: makeAudioEntry('hi', audioOverrides.hi),
    },
    qrCode: {
      token: 'PyY5V-_5wlSbGiFjnMy6yg',
      url: 'https://almana-project.vercel.app/medicine/PyY5V-_5wlSbGiFjnMy6yg',
      generatedAt: '2026-12-30T10:00:00.000Z',
    },
    isActive: true,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
  };
}

function createWrapper(locale: AdminLocale, queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AdminLocaleProvider initialLocale={locale}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </AdminLocaleProvider>
    );
  };
}

describe('Audio Generation & Medicine Mutation Toasts', () => {
  beforeEach(() => {
    mockedGetById.mockReset();
    mockedRetryAudio.mockReset();
    mockedUpdateMedicine.mockReset();
    mockedTranslateMedicine.mockReset();
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.loading).mockClear();
    vi.mocked(toast.dismiss).mockClear();
  });

  it('displays a single success toast when background audio generation transitions from generating to ready and prevents duplicates on re-render', () => {
    const queryClient = new QueryClient();
    const initialMed = makeMedicine({ ar: { status: 'generating' } });

    const { rerender } = renderHook(
      ({ med }) => useAudioGenerationNotifications(med),
      {
        initialProps: { med: initialMed },
        wrapper: createWrapper('en', queryClient),
      }
    );

    expect(toast.success).not.toHaveBeenCalled();

    const readyMed = makeMedicine({
      ar: {
        status: 'ready',
        url: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/m1_ar.mp3',
        generatedAt: '2026-12-30T12:00:00.000Z',
      },
    });

    rerender({ med: readyMed });
    // Re-rendering with the same completed status must NOT fire duplicate toasts
    rerender({ med: { ...readyMed } });

    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith(
      'Audio generated successfully',
      expect.objectContaining({
        id: getAudioToastId('med-42', 'ar'),
        description: 'Spoken guidance for Arabic is now ready.',
      })
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('displays the exact 10-hour Arabic and English quota exhaustion toasts without provider names and deduplicates multi-language quota failures', () => {
    const queryClient = new QueryClient();

    // Arabic locale: 2 languages fail simultaneously from quota exhaustion -> ONE toast with exact required Arabic copy
    const generatingAr = makeMedicine({
      ar: { status: 'generating' },
      en: { status: 'generating' },
    });

    const { rerender: rerenderAr } = renderHook(
      ({ med }) => useAudioGenerationNotifications(med),
      {
        initialProps: { med: generatingAr },
        wrapper: createWrapper('ar', queryClient),
      }
    );

    const quotaFailedAr = makeMedicine({
      ar: { status: 'failed', errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: null },
      en: { status: 'failed', errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: null },
    });
    rerenderAr({ med: quotaFailedAr });
    rerenderAr({ med: { ...quotaFailedAr } });

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      'رصيد إنشاء الصوت المتاح انتهى حاليًا. يمكنك المحاولة مرة أخرى بعد 10 ساعات.',
      expect.objectContaining({ id: AUDIO_QUOTA_TOAST_ID })
    );
    expect(toast.success).not.toHaveBeenCalled();

    // English locale
    vi.mocked(toast.error).mockClear();
    const generatingEn = makeMedicine({ ku: { status: 'generating' } });
    const { rerender: rerenderEn } = renderHook(
      ({ med }) => useAudioGenerationNotifications(med),
      {
        initialProps: { med: generatingEn },
        wrapper: createWrapper('en', queryClient),
      }
    );

    rerenderEn({
      med: makeMedicine({
        ku: { status: 'failed', errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: null },
      }),
    });

    expect(toast.error).toHaveBeenCalledTimes(1);
    const englishMessage = vi.mocked(toast.error).mock.calls[0]?.[0] as string;
    expect(englishMessage).toBe(
      'Your available audio generation credits have been exhausted. Please try again in 10 hours.'
    );
    expect(englishMessage).not.toMatch(/gemini|google|openai|cloudinary|tts|model/i);
  });

  it('displays a distinct temporary error toast (not quota exhaustion) when audio fails due to transient service issues', () => {
    const queryClient = new QueryClient();
    const { rerender } = renderHook(
      ({ med }) => useAudioGenerationNotifications(med),
      {
        initialProps: { med: makeMedicine({ hi: { status: 'generating' } }) },
        wrapper: createWrapper('en', queryClient),
      }
    );

    rerender({
      med: makeMedicine({
        hi: { status: 'failed', errorCode: 'AUDIO_SERVICE_UNAVAILABLE', retryAfter: null },
      }),
    });

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      'Audio generation is temporarily unavailable. Please try again shortly.',
      expect.objectContaining({ id: getAudioToastId('med-42', 'hi') })
    );
  });

  it('transitions retryAudio loading toast without firing a premature success toast and handles synchronous 429 rate-limit vs quota errors accurately', async () => {
    const queryClient = new QueryClient();
    mockedRetryAudio
      .mockResolvedValueOnce({
        medicine: makeMedicine({ ar: { status: 'generating' } }),
        language: 'ar',
      })
      .mockRejectedValueOnce(
        new ApiError({
          status: 429,
          code: 'HTTP_429',
          details: { errors: [{ code: 'RATE_LIMIT_EXCEEDED' }] },
        })
      );

    const { result } = renderHook(() => useRetryMedicineAudioMutation('med-42'), {
      wrapper: createWrapper('en', queryClient),
    });

    // 1. Async generation starts -> loading toast shown, NO premature success or failure toast
    await act(async () => {
      await result.current.mutateAsync('ar');
    });

    expect(toast.loading).toHaveBeenCalledWith(
      'Generating audio for Arabic…',
      expect.objectContaining({ id: getAudioToastId('med-42', 'ar') })
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();

    // 2. Plain HTTP 429 route rate limit -> temporary rate-limit message, NOT 10-hour credit exhaustion
    await act(async () => {
      await expect(result.current.mutateAsync('ar')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Too many audio generation requests right now. Please wait a moment and try again.',
        expect.objectContaining({ id: getAudioToastId('med-42', 'ar') })
      );
    });
  });

  it('does NOT display a failure toast when a medicine update succeeds and a subsequent background refetch fails', async () => {
    const queryClient = new QueryClient();
    vi.spyOn(queryClient, 'invalidateQueries').mockRejectedValue(
      new Error('Simulated background refetch failure')
    );

    const updatedMed = makeMedicine();
    mockedUpdateMedicine.mockResolvedValueOnce(updatedMed);

    const { result } = renderHook(() => useUpdateMedicineMutation('med-42'), {
      wrapper: createWrapper('en', queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ name: 'Amoxicillin 500mg' });
    });

    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('does NOT show a translation failure toast when translation succeeds and a background medicine refetch fails', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const editableMed = makeMedicine();
    const editableWithPendingAr: AdminMedicine = {
      ...editableMed,
      supportedLanguages: ['en', 'ar'],
      translationStatus: { en: 'approved', ar: 'not_translated', ku: 'not_translated', hi: 'not_translated' },
    };

    // Initial detail load succeeds; any subsequent background refetch fails
    mockedGetById
      .mockResolvedValueOnce(editableWithPendingAr)
      .mockRejectedValue(
        new ApiError({
          message: 'Background refresh failed',
          status: null,
          code: 'NETWORK_ERROR',
          isNetworkError: true,
        })
      );

    mockedTranslateMedicine.mockResolvedValueOnce({
      results: {
        ar: {
          status: 'needs_review',
          fields: {
            name: 'أموكسيسيلين 500 ملغ',
            description: 'مضاد حيوي',
            indications: 'الالتهابات',
            warnings: 'تحذير حساسية',
            sideEffects: 'غثيان خفيف',
            usageInstructions: 'كبسولة كل 8 ساعات',
          },
          numericWarning: false,
        },
      },
    });

    render(
      <AdminLocaleProvider initialLocale="en">
        <QueryClientProvider client={queryClient}>
          <MedicineEditView id="med-42" />
        </QueryClientProvider>
      </AdminLocaleProvider>
    );

    const translateBtn = await screen.findByRole('button', {
      name: /Translate Content/i,
    });
    fireEvent.click(translateBtn);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        'Translation completed successfully',
        expect.objectContaining({ id: 'medicine-translation-operation' })
      );
    });

    // Trigger a failing background refetch of the medicine detail query
    await act(async () => {
      await queryClient.refetchQueries().catch(() => undefined);
    });

    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
