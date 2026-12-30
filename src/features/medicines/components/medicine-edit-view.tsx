'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ErrorState } from '@/components/common/error-state';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import type { SupportedLanguage } from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { isApiError } from '@/lib/api-error';
import {
  formValuesToMedicinePayload,
  inferInitialReviewStatuses,
  inferSourceLanguage,
  medicineToFormValues,
  type MedicineFormValues,
} from '@/schemas/medicine';
import {
  useAudioGenerationNotifications,
  useDeleteMedicineImageMutation,
  useMedicineDetail,
  useRetryMedicineAudioMutation,
  useUpdateMedicineMutation,
  useUploadMedicineImageMutation,
} from '../hooks/use-medicines';
import { MedicineForm } from './medicine-form';
import { MedicineNotFoundState } from './medicine-not-found';

interface MedicineEditViewProps {
  id: string;
}

export function MedicineEditView({ id }: MedicineEditViewProps) {
  const router = useRouter();
  const { t } = useAdminLocale();
  const medicineQuery = useMedicineDetail(id);
  const updateMutation = useUpdateMedicineMutation(id);
  const uploadImageMutation = useUploadMedicineImageMutation(id);
  const deleteImageMutation = useDeleteMedicineImageMutation(id);
  const retryAudioMutation = useRetryMedicineAudioMutation(id);

  useAudioGenerationNotifications(medicineQuery.data);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [retryingAudioLang, setRetryingAudioLang] =
    useState<SupportedLanguage | null>(null);

  if (medicineQuery.isPending) {
    return <PageSkeleton />;
  }

  const isNotFound =
    medicineQuery.isError &&
    isApiError(medicineQuery.error) &&
    (medicineQuery.error.status === 404 || medicineQuery.error.status === 400);

  if (isNotFound) {
    return <MedicineNotFoundState />;
  }

  if (medicineQuery.isError || !medicineQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t.medicines.editPageTitle}
          backHref={ROUTES.MEDICINES}
          backLabel={t.medicines.backToMedicines}
        />
        <ErrorState
          error={medicineQuery.error}
          title={t.medicines.loadDetailError}
          onRetry={() => void medicineQuery.refetch()}
        />
      </div>
    );
  }

  const medicine = medicineQuery.data;
  const sourceLanguage = inferSourceLanguage(medicine);

  const handleSubmit = (
    values: MedicineFormValues,
    reviewStatuses: Parameters<typeof formValuesToMedicinePayload>[1]
  ) => {
    const payload = formValuesToMedicinePayload(values, reviewStatuses);
    updateMutation.mutate(payload, {
      onSuccess: () => {
        router.push(ROUTES.medicineDetail(id));
      },
    });
  };

  const handleSelectImageFile = (file: File) => {
    setUploadProgress(0);
    uploadImageMutation.mutate(
      {
        file,
        onProgress: (percent) => setUploadProgress(percent),
      },
      {
        onSettled: () => setUploadProgress(null),
      }
    );
  };

  const handleRemoveImage = () => {
    deleteImageMutation.mutate();
  };

  const handleRetryAudio = (lang: SupportedLanguage) => {
    setRetryingAudioLang(lang);
    retryAudioMutation.mutate(lang, {
      onSettled: () => setRetryingAudioLang(null),
    });
  };

  return (
    <div>
      <PageHeader
        title={t.medicines.editPageHeading(medicine.name)}
        description={t.medicines.editPageDescription(medicine.genericName)}
        backHref={ROUTES.medicineDetail(id)}
        backLabel={t.medicines.backToDetails}
      />

      <MedicineForm
        mode="edit"
        initialValues={medicineToFormValues(medicine)}
        initialReviewStatuses={inferInitialReviewStatuses(medicine, sourceLanguage)}
        imageUrl={medicine.image?.url ?? null}
        onSelectImageFile={handleSelectImageFile}
        onRemoveImage={handleRemoveImage}
        isUploadingImage={uploadImageMutation.isPending}
        imageUploadProgress={uploadProgress}
        isRemovingImage={deleteImageMutation.isPending}
        audioMeta={medicine.audioMeta}
        audioFiles={medicine.audioFiles}
        onRetryAudio={handleRetryAudio}
        retryingAudioLang={retryingAudioLang}
        cancelHref={ROUTES.medicineDetail(id)}
        isSubmitting={updateMutation.isPending}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
