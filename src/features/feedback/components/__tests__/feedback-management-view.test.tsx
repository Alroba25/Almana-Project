import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminLocaleProvider } from '@/context/admin-locale-context';
import { feedbackService } from '@/services/feedback.service';
import { medicinesService } from '@/services/medicines.service';
import { FeedbackManagementView } from '../feedback-management-view';

vi.mock('@/services/feedback.service', () => ({
  feedbackService: {
    basePath: '/admin/feedback',
    list: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

vi.mock('@/services/medicines.service', () => ({
  medicinesService: {
    basePath: '/admin/medicines',
    list: vi.fn(),
  },
}));

const mockedFeedbackList = vi.mocked(feedbackService.list);
const mockedUpdateStatus = vi.mocked(feedbackService.updateStatus);
const mockedMedicinesList = vi.mocked(medicinesService.list);

function renderView(locale: 'en' | 'ar' = 'en') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminLocaleProvider initialLocale={locale}>
        <FeedbackManagementView />
      </AdminLocaleProvider>
    </QueryClientProvider>
  );
}

describe('FeedbackManagementView — Admin Analytics & Moderation', () => {
  beforeEach(() => {
    mockedFeedbackList.mockReset();
    mockedUpdateStatus.mockReset();
    mockedMedicinesList.mockReset();

    mockedMedicinesList.mockResolvedValue({
      count: 1,
      medicines: [],
    });

    mockedFeedbackList.mockResolvedValue({
      items: [
        {
          id: 'fb-101',
          medicineId: 'med-1',
          medicineName: 'Amoxicillin 500mg',
          medicineGenericName: 'Amoxicillin',
          rating: 5,
          comment: 'Very helpful dosage guide.',
          language: 'en',
          status: 'pending',
          createdAt: '2026-12-30T02:00:00.000Z',
          updatedAt: '2026-12-30T02:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
      summary: {
        totalFeedback: 1,
        totalSubmissions: 1,
        averageRating: 5,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
        pendingCount: 1,
        reviewedCount: 0,
        hiddenCount: 0,
      },
    });
  });

  it('displays genuine feedback summary metrics and marks feedback as reviewed', async () => {
    mockedUpdateStatus.mockResolvedValueOnce({
      feedback: {
        id: 'fb-101',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        medicineGenericName: 'Amoxicillin',
        rating: 5,
        comment: 'Very helpful dosage guide.',
        language: 'en',
        status: 'reviewed',
        createdAt: '2026-12-30T02:00:00.000Z',
        updatedAt: '2026-12-30T02:10:00.000Z',
      },
    });

    renderView('en');

    await screen.findByText('Very helpful dosage guide.');
    expect(screen.getByText('5.0')).toBeInTheDocument();
    expect(screen.getByText('Amoxicillin 500mg')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await waitFor(() => {
      expect(mockedUpdateStatus).toHaveBeenCalledWith('fb-101', 'reviewed');
    });
  });

  it('renders cleanly in Arabic RTL mode', async () => {
    renderView('ar');

    expect(
      await screen.findByRole('button', { name: 'تحديد كمراجع' })
    ).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByText('تقييمات المرضى')).toBeInTheDocument();
    expect(screen.getByText('متوسط التقييم')).toBeInTheDocument();
  });
});
