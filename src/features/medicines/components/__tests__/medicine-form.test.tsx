import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminLocaleProvider } from '@/context/admin-locale-context';
import {
  TranslationClientError,
  translationService,
} from '@/services/translation.service';
import type { MedicineAudioFilesMap, MedicineAudioMetaMap } from '@/types/medicine';
import { MedicineForm } from '../medicine-form';

vi.mock('@/services/translation.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/translation.service')>();
  return {
    ...actual,
    translationService: {
      translateMedicine: vi.fn(),
    },
  };
});

const mockedTranslateMedicine = vi.mocked(translationService.translateMedicine);

const SAMPLE_AUDIO_FILES: MedicineAudioFilesMap = {
  en: 'https://res.cloudinary.com/demo/video/upload/v1/smartmed-qr/medicine-audio/m1_en.mp3',
  ar: null,
  ku: null,
  hi: null,
};

const SAMPLE_AUDIO_META: MedicineAudioMetaMap = {
  en: {
    url: SAMPLE_AUDIO_FILES.en,
    publicId: 'smartmed-qr/medicine-audio/m1_en',
    language: 'en',
    generatedAt: '2026-12-28T10:00:00.000Z',
    contentHash: 'hash-en',
    status: 'ready',
  },
  ar: {
    url: null,
    publicId: null,
    language: 'ar',
    generatedAt: null,
    contentHash: null,
    status: 'generating',
  },
  ku: {
    url: null,
    publicId: null,
    language: 'ku',
    generatedAt: null,
    contentHash: null,
    status: 'failed',
  },
  hi: {
    url: null,
    publicId: null,
    language: 'hi',
    generatedAt: null,
    contentHash: null,
    status: 'not_generated',
  },
};

describe('MedicineForm — Arabic RTL, Active Switch, Translation Statuses & Audio Panels', () => {
  beforeEach(() => {
    mockedTranslateMedicine.mockReset();
  });

  it('renders Arabic RTL layout with properly separated Active toggle and RTL-aware Switch thumb', () => {
    const onSubmit = vi.fn();

    render(
      <AdminLocaleProvider initialLocale="ar">
        <MedicineForm
          mode="edit"
          initialValues={{
            sourceLanguage: 'ar',
            supportedLanguages: ['ar', 'en', 'ku'],
            name: 'أموكسيسيلين 500 ملغ',
            genericName: 'Amoxicillin',
            description: 'مضاد حيوي واسع الطيف.',
            indications: 'الالتهابات البكتيرية.',
            usageInstructions: 'كبسولة كل 8 ساعات.',
            warnings: 'تجنب عند الحساسية للبنسلين.',
            sideEffects: 'غثيان خفيف.',
            isActive: true,
            translations: {
              ar: {
                name: 'أموكسيسيلين 500 ملغ',
                description: 'مضاد حيوي واسع الطيف.',
                indications: 'الالتهابات البكتيرية.',
                usageInstructions: 'كبسولة كل 8 ساعات.',
                warnings: 'تجنب عند الحساسية للبنسلين.',
                sideEffects: 'غثيان خفيف.',
              },
              en: {
                name: 'Amoxicillin 500mg',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
              ku: {
                name: 'ئەمۆکسیسیلین 500mg',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
              hi: {
                name: '',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
            },
          }}
          initialReviewStatuses={{
            ar: 'approved',
            en: 'needs_review',
            ku: 'approved',
            hi: 'not_translated',
          }}
          audioMeta={SAMPLE_AUDIO_META}
          audioFiles={SAMPLE_AUDIO_FILES}
          onSelectImageFile={vi.fn()}
          onRemoveImage={vi.fn()}
          onRetryAudio={vi.fn()}
          cancelHref="/medicines"
          isSubmitting={false}
          onSubmit={onSubmit}
        />
      </AdminLocaleProvider>
    );

    // Document direction updated to RTL for Arabic
    expect(document.documentElement.dir).toBe('rtl');

    // Dedicated Active toggle container keeps label and switch clearly separated
    const activeRow = screen.getByTestId('medicine-active-toggle-row');
    expect(activeRow).toHaveTextContent('حالة الدواء:');
    expect(activeRow).toHaveTextContent('نشط');
    expect(activeRow).toHaveTextContent('مرئي عبر رمز QR');

    const toggleSwitch = screen.getByRole('switch');
    expect(toggleSwitch).toHaveAttribute('aria-checked', 'true');
    // RTL-aware thumb uses negative translate in RTL and positive in LTR (never overflows)
    const thumb = toggleSwitch.querySelector('span');
    expect(thumb?.className).toContain('rtl:-translate-x-5');
    expect(thumb?.className).toContain('ltr:translate-x-5');

    // Toggling updates badge & visibility text cleanly
    fireEvent.click(toggleSwitch);
    expect(toggleSwitch).toHaveAttribute('aria-checked', 'false');
    expect(activeRow).toHaveTextContent('غير نشط');
    expect(activeRow).toHaveTextContent('مخفي عن المرضى');

    // All key organized sections are present in Arabic
    expect(screen.getByText('المعلومات الأساسية للدواء')).toBeInTheDocument();
    expect(screen.getByText('اللغة الأصلية واللغات المدعومة')).toBeInTheDocument();
    expect(screen.getByText('مراجعة الترجمات')).toBeInTheDocument();
    expect(screen.getByText('محتوى الدواء حسب اللغة')).toBeInTheDocument();
    expect(screen.getByText('التوجيه الصوتي التلقائي')).toBeInTheDocument();
    expect(screen.getByText('صورة عبوة الدواء')).toBeInTheDocument();
  });

  it('handles translation partial success, all-failed errors, and per-language audio retry in LTR', async () => {
    const onRetryAudio = vi.fn();

    mockedTranslateMedicine
      .mockRejectedValueOnce(
        new TranslationClientError(
          'TRANSLATION_UNAVAILABLE',
          'Translation service is temporarily busy',
          503,
          { ar: 'Busy', ku: 'Busy' }
        )
      )
      .mockResolvedValueOnce({
        results: {
          ar: {
            status: 'needs_review',
            fields: {
              name: 'باراسيتامول 500 ملغ',
              description: 'مسكن للألم.',
              indications: '',
              usageInstructions: 'قرص كل 6 ساعات.',
              warnings: '',
              sideEffects: '',
            },
            numericWarning: false,
          },
          ku: {
            status: 'failed',
            reason: 'Temporarily busy',
          },
        },
      });

    render(
      <AdminLocaleProvider initialLocale="en">
        <MedicineForm
          mode="edit"
          initialValues={{
            sourceLanguage: 'en',
            supportedLanguages: ['en', 'ar', 'ku'],
            name: 'Paracetamol 500mg',
            genericName: 'Acetaminophen',
            description: 'Pain reliever.',
            indications: '',
            usageInstructions: 'Take 1 tablet every 6 hours.',
            warnings: '',
            sideEffects: '',
            isActive: true,
            translations: {
              en: {
                name: 'Paracetamol 500mg',
                description: 'Pain reliever.',
                indications: '',
                usageInstructions: 'Take 1 tablet every 6 hours.',
                warnings: '',
                sideEffects: '',
              },
              ar: {
                name: '',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
              ku: {
                name: 'پاراسیتامۆڵ 500mg',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
              hi: {
                name: '',
                description: '',
                indications: '',
                usageInstructions: '',
                warnings: '',
                sideEffects: '',
              },
            },
          }}
          initialReviewStatuses={{
            en: 'approved',
            ar: 'not_translated',
            ku: 'approved',
            hi: 'not_translated',
          }}
          audioMeta={SAMPLE_AUDIO_META}
          audioFiles={SAMPLE_AUDIO_FILES}
          onSelectImageFile={vi.fn()}
          onRemoveImage={vi.fn()}
          onRetryAudio={onRetryAudio}
          cancelHref="/medicines"
          isSubmitting={false}
          onSubmit={vi.fn()}
        />
      </AdminLocaleProvider>
    );

    expect(document.documentElement.dir).toBe('ltr');

    // 1. Trigger translation -> backend returns 503 all-failed -> Retry Failed appears
    fireEvent.click(screen.getByRole('button', { name: /Translate Content/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retry Failed/i })).toBeInTheDocument();
    });

    // 2. Click Retry Failed -> Arabic succeeds as Needs Medical Review while Kurdish stays Failed
    fireEvent.click(screen.getByRole('button', { name: /Retry Failed/i }));
    await waitFor(() => {
      expect(screen.getByDisplayValue('باراسيتامول 500 ملغ')).toBeInTheDocument();
    });

    // 3. Audio status panels display accurate per-language states and trigger retry for failed Kurdish
    const enAudioPanel = screen.getByTestId('audio-status-panel-en');
    const arAudioPanel = screen.getByTestId('audio-status-panel-ar');
    const kuAudioPanel = screen.getByTestId('audio-status-panel-ku');

    expect(enAudioPanel).toHaveAttribute('data-status', 'ready');
    expect(arAudioPanel).toHaveAttribute('data-status', 'generating');
    expect(kuAudioPanel).toHaveAttribute('data-status', 'failed');

    const retryKuBtn = kuAudioPanel.querySelector('button');
    expect(retryKuBtn).toBeTruthy();
    fireEvent.click(retryKuBtn as HTMLButtonElement);
    expect(onRetryAudio).toHaveBeenCalledWith('ku');
  });
});
