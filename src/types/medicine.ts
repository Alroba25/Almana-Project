import type { SupportedLanguage } from '@/constants/languages';
import type {
  PersistedTranslationReviewStatus,
  SourceLanguage,
} from '@/lib/translation/types';

export interface MedicineTranslationContent {
  name: string;
  description: string;
  indications: string;
  warnings: string;
  sideEffects: string;
  usageInstructions: string;
}

export type MedicineTranslationsMap = Record<SupportedLanguage, MedicineTranslationContent>;

export type MedicineAudioFilesMap = Record<SupportedLanguage, string | null>;

export type AudioGenerationStatus =
  | 'not_generated'
  | 'generating'
  | 'ready'
  | 'failed'
  | 'outdated';

export type AudioGenerationErrorCode =
  | 'AUDIO_QUOTA_EXHAUSTED'
  | 'AUDIO_RATE_LIMITED'
  | 'AUDIO_SERVICE_UNAVAILABLE'
  | 'AUDIO_NOT_CONFIGURED'
  | 'AUDIO_GENERATION_FAILED';

export interface MedicineImage {
  readonly url: string;
  readonly publicId: string;
  readonly format: string | null;
  readonly width: number | null;
  readonly height: number | null;
}

export interface MedicineAudioMetaEntry {
  readonly url: string | null;
  readonly publicId: string | null;
  readonly language: SupportedLanguage;
  readonly generatedAt: string | null;
  readonly contentHash: string | null;
  readonly status: AudioGenerationStatus;
  readonly errorCode?: AudioGenerationErrorCode | null;
  readonly retryAfter?: string | null;
}

export type MedicineAudioMetaMap = Record<SupportedLanguage, MedicineAudioMetaEntry>;

export type MedicineTranslationStatusMap = Partial<
  Record<SupportedLanguage, PersistedTranslationReviewStatus>
>;

export interface MedicineQrSummary {
  readonly token: string;
  readonly url: string;
  readonly generatedAt: string | null;
}

export interface AdminMedicine {
  readonly id: string;
  readonly name: string;
  readonly genericName: string;
  readonly description: string;
  readonly indications: string;
  readonly warnings: string;
  readonly sideEffects: string;
  readonly usageInstructions: string;
  readonly image?: MedicineImage | null;
  readonly translations: MedicineTranslationsMap;
  readonly audioFiles: MedicineAudioFilesMap;
  readonly audioMeta?: MedicineAudioMetaMap;
  readonly qrCode: MedicineQrSummary;
  readonly isActive: boolean;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
  /**
   * Forward-compatible metadata fields prepared for backend persistence once
   * Medicine schema adds sourceLanguage, supportedLanguages, and translationStatus.
   */
  readonly sourceLanguage?: SourceLanguage;
  readonly supportedLanguages?: SupportedLanguage[];
  readonly translationStatus?: MedicineTranslationStatusMap;
}

export interface ListMedicinesParams {
  search?: string;
  isActive?: 'true' | 'false';
}

export interface ListMedicinesResponseData {
  readonly medicines: AdminMedicine[];
  readonly count: number;
}

export interface MedicineDetailResponseData {
  readonly medicine: AdminMedicine;
}

export interface CreateMedicineResponseData {
  readonly medicine: AdminMedicine;
  readonly qrImageDataUrl: string;
}

export interface DeleteMedicineResponseData {
  readonly id: string;
}

export interface UploadMedicineImageResponseData {
  readonly medicine: AdminMedicine;
  readonly image: MedicineImage | null;
}

export interface RetryMedicineAudioResponseData {
  readonly medicine: AdminMedicine;
  readonly language: SupportedLanguage;
}

export interface MedicineQrCodeData {
  readonly token: string;
  readonly url: string;
  readonly generatedAt: string | null;
  readonly imageDataUrl: string;
  readonly svg: string;
}

export interface MedicineQrResponseData {
  readonly medicineId: string;
  readonly medicineName: string;
  readonly supportedLanguages?: SupportedLanguage[];
  readonly qrCode: MedicineQrCodeData;
}

export interface CreateMedicinePayload {
  name: string;
  genericName: string;
  description?: string;
  indications?: string;
  warnings?: string;
  sideEffects?: string;
  usageInstructions?: string;
  sourceLanguage?: SourceLanguage;
  supportedLanguages?: SupportedLanguage[];
  translationStatus?: MedicineTranslationStatusMap;
  translations?: Partial<Record<SupportedLanguage, Partial<MedicineTranslationContent>>>;
  audioFiles?: Partial<Record<SupportedLanguage, string | null>>;
  isActive?: boolean;
}

export type UpdateMedicinePayload = Partial<CreateMedicinePayload>;

export interface PublicMedicineContent {
  readonly name: string;
  readonly genericName: string;
  readonly description: string;
  readonly indications: string;
  readonly warnings: string;
  readonly sideEffects: string;
  readonly usageInstructions: string;
}

export interface PublicMedicineResponseData {
  readonly id: string;
  readonly qrToken: string;
  readonly language: SupportedLanguage;
  readonly supportedLanguages: SupportedLanguage[];
  readonly imageUrl?: string | null;
  readonly medicine: PublicMedicineContent;
  readonly audioUrl: string | null;
  readonly audioStatus?: AudioGenerationStatus;
  readonly availableAudioLanguages: SupportedLanguage[];
}
