'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/page-header';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { notifyWarning } from '@/lib/toast';
import {
  formValuesToMedicinePayload,
  type MedicineFormValues,
} from '@/schemas/medicine';
import { medicinesService } from '@/services/medicines.service';
import { useCreateMedicineMutation } from '../hooks/use-medicines';
import { medicinesKeys } from '../query-keys';
import { MedicineForm } from './medicine-form';

export function MedicineCreateView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();
  const createMutation = useCreateMedicineMutation();

  const [stagedImageFile, setStagedImageFile] = useState<File | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const handleSubmit = (
    values: MedicineFormValues,
    reviewStatuses: Parameters<typeof formValuesToMedicinePayload>[1]
  ) => {
    const payload = formValuesToMedicinePayload(values, reviewStatuses);
    createMutation.mutate(payload, {
      onSuccess: async (result) => {
        if (stagedImageFile) {
          setIsUploadingImage(true);
          setUploadProgress(0);
          try {
            const uploaded = await medicinesService.uploadImage(
              result.medicine.id,
              stagedImageFile,
              (percent) => setUploadProgress(percent)
            );
            queryClient.setQueryData(
              medicinesKeys.detail(result.medicine.id),
              uploaded.medicine
            );
            void queryClient.invalidateQueries({ queryKey: medicinesKeys.lists() });
          } catch {
            notifyWarning(
              t.toasts.imageUploadError,
              t.toasts.imageUploadDeferredWarning
            );
          } finally {
            setIsUploadingImage(false);
            setUploadProgress(null);
          }
        }
        router.push(ROUTES.medicineDetail(result.medicine.id));
      },
    });
  };

  return (
    <div>
      <PageHeader
        title={t.medicines.newPageTitle}
        description={t.medicines.newPageDescription}
        backHref={ROUTES.MEDICINES}
        backLabel={t.medicines.backToMedicines}
      />

      <MedicineForm
        mode="create"
        stagedImageFile={stagedImageFile}
        onSelectImageFile={(file) => setStagedImageFile(file)}
        onRemoveImage={() => setStagedImageFile(null)}
        isUploadingImage={isUploadingImage}
        imageUploadProgress={uploadProgress}
        cancelHref={ROUTES.MEDICINES}
        isSubmitting={createMutation.isPending || isUploadingImage}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
