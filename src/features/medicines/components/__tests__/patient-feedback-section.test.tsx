import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GOOGLE_MAPS_REVIEW_URL } from '@/constants/feedback';
import { PATIENT_UI_STRINGS } from '@/constants/languages';
import { ApiError } from '@/lib/api-error';
import { publicMedicinesService } from '@/services/public-medicines.service';
import { PatientFeedbackSection } from '../patient-feedback-section';

vi.mock('@/services/public-medicines.service', () => ({
  publicMedicinesService: {
    basePath: '/public/medicines',
    getByQrToken: vi.fn(),
    submitFeedback: vi.fn(),
    getFeedbackSummary: vi.fn(),
  },
}));

const mockedSubmitFeedback = vi.mocked(publicMedicinesService.submitFeedback);

describe('PatientFeedbackSection — Star Rating, Submission & Google Maps CTA', () => {
  beforeEach(() => {
    mockedSubmitFeedback.mockReset();
  });

  it('validates rating selection, supports keyboard star navigation, submits English feedback, and shows Google Maps CTA only after success', async () => {
    mockedSubmitFeedback.mockResolvedValueOnce({
      feedback: {
        id: 'fb-1',
        rating: 5,
        language: 'en',
        createdAt: '2026-12-30T03:00:00.000Z',
      },
    });

    render(
      <PatientFeedbackSection
        qrToken="qr-demo-token"
        language="en"
        dir="ltr"
        strings={PATIENT_UI_STRINGS.en}
      />
    );

    expect(screen.getByText('Was this information helpful?')).toBeInTheDocument();
    expect(screen.queryByTestId('google-maps-review-cta')).toBeNull();

    // Submitting without selecting stars shows validation error and makes no API call
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));
    expect(
      screen.getByText(PATIENT_UI_STRINGS.en.feedbackRatingRequired)
    ).toBeInTheDocument();
    expect(mockedSubmitFeedback).not.toHaveBeenCalled();

    // Select 4 stars then press ArrowRight to reach 5 stars
    const fourStar = screen.getByRole('radio', { name: '4 out of 5 stars' });
    fireEvent.click(fourStar);
    expect(fourStar).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(fourStar, { key: 'ArrowRight' });
    expect(
      screen.getByRole('radio', { name: '5 out of 5 stars' })
    ).toHaveAttribute('aria-checked', 'true');

    // Enter written comment and submit
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Very clear instructions and helpful audio guide.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    await waitFor(() => {
      expect(mockedSubmitFeedback).toHaveBeenCalledWith('qr-demo-token', {
        rating: 5,
        comment: 'Very clear instructions and helpful audio guide.',
        language: 'en',
      });
    });

    expect(await screen.findByTestId('patient-feedback-success')).toBeInTheDocument();
    const googleLink = screen.getByRole('link', {
      name: /Share your review on Google Maps/i,
    });
    expect(googleLink).toHaveAttribute('href', GOOGLE_MAPS_REVIEW_URL);
    expect(googleLink).toHaveAttribute('target', '_blank');
    expect(googleLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders proper Arabic RTL feedback flow and reveals Arabic Google Maps CTA after submission', async () => {
    mockedSubmitFeedback.mockResolvedValueOnce({
      feedback: {
        id: 'fb-ar-1',
        rating: 4,
        language: 'ar',
        createdAt: '2026-12-30T03:05:00.000Z',
      },
    });

    render(
      <PatientFeedbackSection
        qrToken="qr-demo-token"
        language="ar"
        dir="rtl"
        strings={PATIENT_UI_STRINGS.ar}
      />
    );

    const section = screen.getByTestId('patient-feedback-section');
    expect(section).toHaveAttribute('dir', 'rtl');
    expect(screen.getByText('هل كانت المعلومات واضحة؟')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: '4 من 5 نجوم' }));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'المعلومات واضحة وسهلة الفهم.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'إرسال التقييم' }));

    await screen.findByTestId('patient-feedback-success');
    const googleLink = screen.getByRole('link', {
      name: /شارك تقييمك على Google Maps/i,
    });
    expect(googleLink).toHaveAttribute('href', GOOGLE_MAPS_REVIEW_URL);
    expect(googleLink).toHaveAttribute('target', '_blank');
  });

  it('displays error message without fake success or Google Maps CTA when submission fails or hits rate limit', async () => {
    mockedSubmitFeedback.mockRejectedValueOnce(
      new ApiError({
        status: 429,
        message: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
      })
    );

    render(
      <PatientFeedbackSection
        qrToken="qr-demo-token"
        language="en"
        dir="ltr"
        strings={PATIENT_UI_STRINGS.en}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: '3 out of 5 stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    expect(
      await screen.findByText(PATIENT_UI_STRINGS.en.feedbackRateLimited)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('patient-feedback-success')).toBeNull();
    expect(screen.queryByTestId('google-maps-review-cta')).toBeNull();
  });
});
