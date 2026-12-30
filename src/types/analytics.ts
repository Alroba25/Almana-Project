import type { SupportedLanguage } from '@/constants/languages';
import type { DashboardFeedbackAnalytics } from './feedback';

export interface AnalyticsSummary {
  readonly totalMedicines: number;
  readonly activeMedicines: number;
  readonly totalScans: number;
}

export interface MedicineScanMetric {
  readonly medicineId: string;
  readonly medicineName: string;
  readonly genericName: string;
  readonly scanCount: number;
  readonly lastScannedAt: string | null;
}

export interface RecentScanRecord {
  readonly id: string;
  readonly medicineId: string | null;
  readonly medicineName: string;
  readonly language: SupportedLanguage;
  readonly scannedAt: string | null;
}

export interface AnalyticsResponseData {
  readonly summary: AnalyticsSummary;
  readonly scansByLanguage: Record<SupportedLanguage, number>;
  readonly scansPerMedicine: MedicineScanMetric[];
  readonly recentScans: RecentScanRecord[];
  readonly feedback?: DashboardFeedbackAnalytics;
}
