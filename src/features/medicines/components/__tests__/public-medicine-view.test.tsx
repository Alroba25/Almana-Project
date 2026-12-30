import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PATIENT_UI_STRINGS, type SupportedLanguage } from '@/constants/languages';
import { ApiError } from '@/lib/api-error';
import { publicMedicinesService } from '@/services/public-medicines.service';
import type { PublicMedicineResponseData } from '@/types/medicine';
import { PublicMedicineView } from '../public-medicine-view';

vi.mock('@/services/public-medicines.service', () => ({
  publicMedicinesService: {
    basePath: '/public/medicines',
    getByQrToken: vi.fn(),
  },
}));

const mockedGetByQrToken = vi.mocked(publicMedicinesService.getByQrToken);

function makeLanguagePayload(
  lang: SupportedLanguage,
  overrides: Partial<PublicMedicineResponseData> = {}
): PublicMedicineResponseData {
  const catalog: Record<SupportedLanguage, PublicMedicineResponseData> = {
    en: {
      id: 'med-1',
      qrToken: 'qr-demo-token',
      language: 'en',
      supportedLanguages: ['en', 'ar', 'ku', 'hi'],
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/amox.webp',
      medicine: {
        name: 'Paracetamol 500mg',
        genericName: 'Acetaminophen',
        description: 'Pain reliever and fever reducer.',
        indications: 'Mild to moderate pain and fever.',
        warnings: 'Do not exceed 4000mg in 24 hours.',
        sideEffects: 'Rare allergic skin rash.',
        usageInstructions: 'Take 1 tablet every 6 hours with water.',
      },
      audioUrl: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_en.mp3',
      audioStatus: 'ready',
      availableAudioLanguages: ['en', 'ar', 'ku', 'hi'],
    },
    ar: {
      id: 'med-1',
      qrToken: 'qr-demo-token',
      language: 'ar',
      supportedLanguages: ['en', 'ar', 'ku', 'hi'],
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/amox.webp',
      medicine: {
        name: 'باراسيتامول 500 ملغ',
        genericName: 'Acetaminophen',
        description: 'مسكن للألم وخافض للحرارة.',
        indications: 'الألم الخفيف إلى المتوسط والحمى.',
        warnings: 'لا تتجاوز 4000 ملغ خلال 24 ساعة.',
        sideEffects: 'طفح جلدي تحسسي نادر.',
        usageInstructions: 'تناول قرصاً واحداً كل 6 ساعات مع الماء.',
      },
      audioUrl: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_ar.mp3',
      audioStatus: 'ready',
      availableAudioLanguages: ['en', 'ar', 'ku', 'hi'],
    },
    ku: {
      id: 'med-1',
      qrToken: 'qr-demo-token',
      language: 'ku',
      supportedLanguages: ['en', 'ar', 'ku', 'hi'],
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/amox.webp',
      medicine: {
        name: 'پاراسیتامۆڵ 500mg',
        genericName: 'Acetaminophen',
        description: 'ئازارشکێن و دابەزێنەری تا.',
        indications: 'ئازاری سووک و ناوەند و تا.',
        warnings: 'لە 4000mg زیاتر لە 24 کاتژمێردا مەخۆ.',
        sideEffects: 'هەستیاری پێست بە دەگمەن.',
        usageInstructions: 'هەر 6 کاتژمێر 1 حەب لەگەڵ ئاو بخۆ.',
      },
      audioUrl: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_ku.mp3',
      audioStatus: 'ready',
      availableAudioLanguages: ['en', 'ar', 'ku', 'hi'],
    },
    hi: {
      id: 'med-1',
      qrToken: 'qr-demo-token',
      language: 'hi',
      supportedLanguages: ['en', 'ar', 'ku', 'hi'],
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/amox.webp',
      medicine: {
        name: 'पैरासिटामोल 500mg',
        genericName: 'Acetaminophen',
        description: 'दर्द निवारक और बुखार कम करने की दवा।',
        indications: 'हल्का से मध्यम दर्द और बुखार।',
        warnings: '24 घंटे में 4000mg से अधिक न लें।',
        sideEffects: 'दुर्लभ एलर्जी दाने।',
        usageInstructions: 'पानी के साथ हर 6 घंटे में 1 गोली लें।',
      },
      audioUrl: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_hi.mp3',
      audioStatus: 'ready',
      availableAudioLanguages: ['en', 'ar', 'ku', 'hi'],
    },
  };

  return {
    ...catalog[lang],
    ...overrides,
  };
}

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

describe('PublicMedicineView — Language-Synchronized Content & Audio', () => {
  let playSpy: ReturnType<typeof vi.spyOn>;
  let pauseSpy: ReturnType<typeof vi.spyOn>;
  let loadSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockedGetByQrToken.mockReset();
    playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => undefined);
    loadSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'load')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    playSpy.mockRestore();
    pauseSpy.mockRestore();
    loadSpy.mockRestore();
  });

  it('synchronizes content, direction, medicine image, and exact matching audio URL across all 4 languages (en, ar, ku, hi)', async () => {
    mockedGetByQrToken.mockImplementation(async (_token, lang) =>
      makeLanguagePayload(lang ?? 'en')
    );

    renderWithQueryClient(<PublicMedicineView qrToken="qr-demo-token" initialLang="en" />);

    // 1. English
    await screen.findByRole('heading', { name: 'Paracetamol 500mg' });
    expect(screen.getByTestId('public-medicine-image')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/amox.webp'
    );
    expect(screen.getByTestId('public-medicine-content')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByTestId('medicine-audio-element')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_en.mp3'
    );

    // 2. Switch to Arabic (RTL)
    fireEvent.click(screen.getByRole('radio', { name: /العربية/ }));
    await screen.findByRole('heading', { name: 'باراسيتامول 500 ملغ' });
    expect(screen.getByTestId('public-medicine-content')).toHaveAttribute('dir', 'rtl');
    expect(screen.getByTestId('medicine-audio-element')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_ar.mp3'
    );

    // 3. Switch to Kurdish
    fireEvent.click(screen.getByRole('radio', { name: /کوردی/ }));
    await screen.findByRole('heading', { name: 'پاراسیتامۆڵ 500mg' });
    expect(screen.getByTestId('public-medicine-content')).toHaveAttribute('dir', 'rtl');
    expect(screen.getByTestId('medicine-audio-element')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_ku.mp3'
    );

    // 4. Switch to Hindi (LTR)
    fireEvent.click(screen.getByRole('radio', { name: /हिन्दी/ }));
    await screen.findByRole('heading', { name: 'पैरासिटामोल 500mg' });
    expect(screen.getByTestId('public-medicine-content')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByTestId('medicine-audio-element')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_hi.mp3'
    );
  });

  it('stops currently playing audio and resets playback position immediately when switching languages', async () => {
    mockedGetByQrToken.mockImplementation(async (_token, lang) =>
      makeLanguagePayload(lang ?? 'en')
    );

    renderWithQueryClient(<PublicMedicineView qrToken="qr-demo-token" initialLang="en" />);

    await screen.findByRole('heading', { name: 'Paracetamol 500mg' });
    const enAudio = screen.getByTestId('medicine-audio-element') as HTMLAudioElement;

    // Start playing English audio and advance position
    fireEvent.click(screen.getByRole('button', { name: PATIENT_UI_STRINGS.en.playAudio }));
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
    enAudio.currentTime = 18;
    fireEvent.timeUpdate(enAudio);

    // Switch to Arabic while English audio is playing
    fireEvent.click(screen.getByRole('radio', { name: /العربية/ }));

    await screen.findByRole('heading', { name: 'باراسيتامول 500 ملغ' });

    // Previous English audio MUST have been paused and reset to 0
    expect(pauseSpy).toHaveBeenCalled();
    expect(enAudio.currentTime).toBe(0);

    // Newly rendered audio MUST strictly be Arabic at 0:00
    const arAudio = screen.getByTestId('medicine-audio-element') as HTMLAudioElement;
    expect(arAudio).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/med1_ar.mp3'
    );
    expect(arAudio.currentTime).toBe(0);
    expect(screen.getAllByText('0:00').length).toBeGreaterThanOrEqual(1);
  });

  it('keeps approved text visible without cross-language audio fallback when selected language audio is unavailable', async () => {
    mockedGetByQrToken.mockImplementation(async (_token, lang) => {
      const resolvedLang = lang ?? 'en';
      if (resolvedLang === 'ku') {
        return makeLanguagePayload('ku', {
          audioUrl: null,
          audioStatus: 'not_generated',
          availableAudioLanguages: ['en', 'ar'],
        });
      }
      return makeLanguagePayload(resolvedLang);
    });

    renderWithQueryClient(<PublicMedicineView qrToken="qr-demo-token" initialLang="en" />);
    await screen.findByRole('heading', { name: 'Paracetamol 500mg' });

    // Switch to Kurdish whose audio is unavailable
    fireEvent.click(screen.getByRole('radio', { name: /کوردی/ }));
    await screen.findByRole('heading', { name: 'پاراسیتامۆڵ 500mg' });

    // Kurdish text is fully displayed
    expect(
      screen.getByText('هەر 6 کاتژمێر 1 حەب لەگەڵ ئاو بخۆ.')
    ).toBeInTheDocument();

    // Unavailable state shown; NO <audio> element pointing to English or Arabic!
    expect(screen.getByTestId('medicine-audio-unavailable')).toBeInTheDocument();
    expect(
      screen.getByText(PATIENT_UI_STRINGS.ku.audioUnavailable)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('medicine-audio-element')).toBeNull();

    // Retry check button re-fetches Kurdish audio status
    const callsBeforeRetry = mockedGetByQrToken.mock.calls.length;
    fireEvent.click(
      screen.getByRole('button', { name: PATIENT_UI_STRINGS.ku.audioRetryCheck })
    );
    await waitFor(() => {
      expect(mockedGetByQrToken.mock.calls.length).toBeGreaterThan(callsBeforeRetry);
    });
  });

  it('hides outdated audio after text edits and loads fresh regenerated audio once ready', async () => {
    let arabicCallCount = 0;
    mockedGetByQrToken.mockImplementation(async (_token, lang) => {
      const resolvedLang = lang ?? 'en';
      if (resolvedLang === 'ar') {
        arabicCallCount += 1;
        if (arabicCallCount === 1) {
          return makeLanguagePayload('ar', {
            imageUrl: null,
            medicine: {
              ...makeLanguagePayload('ar').medicine,
              usageInstructions: 'تناول قرصاً واحداً كل 8 ساعات بعد الطعام (محدّث).',
            },
            audioUrl: null,
            audioStatus: 'outdated',
            availableAudioLanguages: ['en'],
          });
        }
        return makeLanguagePayload('ar', {
          imageUrl: null,
          medicine: {
            ...makeLanguagePayload('ar').medicine,
            usageInstructions: 'تناول قرصاً واحداً كل 8 ساعات بعد الطعام (محدّث).',
          },
          audioUrl:
            'https://res.cloudinary.com/demo/video/upload/v2/smartmed-qr/medicine-audio/med1_ar_regenerated.mp3',
          audioStatus: 'ready',
          availableAudioLanguages: ['en', 'ar'],
        });
      }
      return makeLanguagePayload(resolvedLang, { imageUrl: null });
    });

    renderWithQueryClient(<PublicMedicineView qrToken="qr-demo-token" initialLang="ar" />);

    // Step 1: Updated Arabic text visible, outdated audio hidden, no broken image
    await screen.findByText('تناول قرصاً واحداً كل 8 ساعات بعد الطعام (محدّث).');
    expect(screen.queryByTestId('public-medicine-image')).toBeNull();
    expect(screen.queryByTestId('medicine-audio-element')).toBeNull();
    expect(screen.getByTestId('medicine-audio-unavailable')).toBeInTheDocument();

    // Step 2: Patient checks again after regeneration completes -> fresh v2 Arabic audio loads
    fireEvent.click(
      screen.getByRole('button', { name: PATIENT_UI_STRINGS.ar.audioRetryCheck })
    );

    const regeneratedAudio = await screen.findByTestId('medicine-audio-element');
    expect(regeneratedAudio).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/video/upload/v2/smartmed-qr/medicine-audio/med1_ar_regenerated.mp3'
    );
  });

  it('recovers from a transient network failure when the patient presses Try again', async () => {
    let attempts = 0;
    mockedGetByQrToken.mockImplementation(async (_token, lang) => {
      attempts += 1;
      if (attempts <= 3) {
        throw new ApiError({
          message: 'Unable to connect right now. Please check your connection and try again.',
          status: null,
          code: 'NETWORK_ERROR',
          isNetworkError: true,
        });
      }
      return makeLanguagePayload(lang ?? 'en');
    });

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          retryDelay: 0,
        },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <PublicMedicineView qrToken="qr-demo-token" initialLang="en" />
      </QueryClientProvider>
    );

    // Wait for initial retries inside usePublicMedicine to settle into error state
    await screen.findByRole(
      'heading',
      { name: PATIENT_UI_STRINGS.en.loadErrorTitle },
      { timeout: 10_000 }
    );
    expect(
      screen.getByText(PATIENT_UI_STRINGS.en.loadErrorDescription)
    ).toBeInTheDocument();

    const retryButton = screen.getByRole('button', { name: PATIENT_UI_STRINGS.en.retry });
    fireEvent.click(retryButton);

    await screen.findByRole('heading', { name: 'Paracetamol 500mg' });
    expect(attempts).toBeGreaterThanOrEqual(4);
  }, 15_000);

  it('displays the not-found message without a retry button when the backend returns 404', async () => {
    mockedGetByQrToken.mockRejectedValue(
      new ApiError({
        message: 'Medicine not found',
        status: 404,
        code: 'HTTP_404',
      })
    );

    renderWithQueryClient(<PublicMedicineView qrToken="missing-token-123" initialLang="en" />);

    await screen.findByRole('heading', { name: PATIENT_UI_STRINGS.en.notFoundTitle });
    expect(
      screen.queryByRole('button', { name: PATIENT_UI_STRINGS.en.retry })
    ).toBeNull();
  });
});
