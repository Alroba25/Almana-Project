import type { SupportedLanguage } from '@/constants/languages';

export type FeedbackStatus = 'pending' | 'reviewed' | 'hidden';

export type RatingValue = 1 | 2 | 3 | 4 | 5;

export type RatingDistribution = Record<RatingValue, number>;

export interface SubmitPublicFeedbackPayload {
  rating: RatingValue;
  comment?: string;
  language: SupportedLanguage;
}

export interface PublicFeedbackReceipt {
  readonly id: string;
  readonly rating: RatingValue;
  readonly language: SupportedLanguage;
  readonly createdAt: string | null;
}

export interface SubmitPublicFeedbackResponseData {
  readonly feedback: PublicFeedbackReceipt;
}

export interface PublicFeedbackSummary {
  readonly totalFeedback: number;
  readonly averageRating: number | null;
  readonly ratingDistribution: RatingDistribution;
}

export interface AdminFeedbackItem {
  readonly id: string;
  readonly medicineId: string | null;
  readonly medicineName: string;
  readonly medicineGenericName: string | null;
  readonly rating: RatingValue;
  readonly comment: string;
  readonly language: SupportedLanguage;
  readonly status: FeedbackStatus;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface AdminFeedbackSummary {
  readonly totalFeedback: number;
  readonly totalSubmissions: number;
  readonly averageRating: number | null;
  readonly ratingDistribution: RatingDistribution;
  readonly pendingCount: number;
  readonly reviewedCount: number;
  readonly hiddenCount: number;
}

export interface DashboardFeedbackAnalytics extends AdminFeedbackSummary {
  readonly recentFeedback: AdminFeedbackItem[];
}

export interface ListAdminFeedbackParams {
  rating?: RatingValue;
  medicineId?: string;
  status?: FeedbackStatus;
  language?: SupportedLanguage;
  page?: number;
  limit?: number;
}

export interface AdminFeedbackPagination {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface ListAdminFeedbackResponseData {
  readonly items: AdminFeedbackItem[];
  readonly pagination: AdminFeedbackPagination;
  readonly summary: AdminFeedbackSummary;
}

export interface UpdateFeedbackStatusResponseData {
  readonly feedback: AdminFeedbackItem;
}
