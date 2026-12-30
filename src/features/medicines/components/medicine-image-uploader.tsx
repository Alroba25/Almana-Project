'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAdminLocale } from '@/context/admin-locale-context';
import { cn } from '@/lib/utils';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

interface MedicineImageUploaderProps {
  /** Existing saved image URL (edit mode) */
  imageUrl?: string | null;
  /** Locally staged image file (create mode) */
  stagedFile?: File | null;
  /** Invoked when a valid image file is selected or dropped */
  onSelectFile: (file: File) => void;
  /** Invoked when the user clicks Remove Image */
  onRemoveImage: () => void;
  /** True while uploading to the backend */
  isUploading?: boolean;
  /** 0-100 upload percentage */
  uploadProgress?: number | null;
  /** True while deleting an existing saved image */
  isRemoving?: boolean;
  disabled?: boolean;
}

export function MedicineImageUploader({
  imageUrl,
  stagedFile,
  onSelectFile,
  onRemoveImage,
  isUploading = false,
  uploadProgress = null,
  isRemoving = false,
  disabled = false,
}: MedicineImageUploaderProps) {
  const { t } = useAdminLocale();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const stagedPreviewUrl = useMemo(() => {
    if (!stagedFile) return null;
    return URL.createObjectURL(stagedFile);
  }, [stagedFile]);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) {
        URL.revokeObjectURL(stagedPreviewUrl);
      }
    };
  }, [stagedPreviewUrl]);

  const activePreviewUrl = stagedPreviewUrl ?? imageUrl ?? null;
  const isBusy = isUploading || isRemoving || disabled;

  const validateAndAccept = (file: File | undefined | null) => {
    if (!file) return;
    setValidationError(null);

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setValidationError(t.medicineForm.validation.invalidImageFormat);
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setValidationError(t.medicineForm.validation.imageTooLarge);
      return;
    }

    onSelectFile(file);
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    validateAndAccept(file);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = event.dataTransfer.files?.[0];
    validateAndAccept(file);
  };

  const triggerFilePicker = () => {
    if (isBusy) return;
    fileInputRef.current?.click();
  };

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="min-w-0 text-start">
          <CardTitle>{t.medicineForm.imageSectionTitle}</CardTitle>
          <CardDescription className="mt-1">
            {t.medicineForm.imageSectionDesc}
          </CardDescription>
        </div>
        <CardAction>
          <Badge variant="secondary" className="whitespace-nowrap">
            {t.medicineForm.imageOptionalBadge}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={isBusy}
          onChange={handleFileInputChange}
        />

        {activePreviewUrl ? (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/25 p-4 sm:flex-row sm:items-center">
            <div className="relative flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card sm:w-44">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePreviewUrl}
                alt={t.medicineForm.imagePreviewAlt}
                className="h-full w-full object-contain p-2"
              />
            </div>

            <div className="flex flex-1 flex-col gap-3">
              {stagedFile && !imageUrl && (
                <p className="text-xs text-muted-foreground">
                  {t.medicineForm.imageStagedNote}
                </p>
              )}

              {isUploading && (
                <div className="space-y-1.5" role="status" aria-live="polite">
                  <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <Loader2 className="size-3.5 animate-spin text-brand-teal-strong" aria-hidden="true" />
                    <span>
                      {t.medicineForm.imageUploadingLabel(uploadProgress ?? 0)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand-teal-strong transition-all duration-200"
                      style={{ width: `${Math.max(8, uploadProgress ?? 15)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={triggerFilePicker}
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  <span>{t.medicineForm.imageReplaceButton}</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => {
                    setValidationError(null);
                    onRemoveImage();
                  }}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {isRemoving ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      <span>{t.medicineForm.imageRemovingLabel}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      <span>{t.medicineForm.imageRemoveButton}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!isBusy) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
              isDragging
                ? 'border-brand-teal bg-accent/55'
                : 'border-border bg-muted/20 hover:border-brand-teal/50 hover:bg-muted/35',
              isBusy && 'pointer-events-none opacity-60'
            )}
          >
            <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-border bg-card text-brand-teal-strong shadow-xs">
              {isUploading ? (
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="size-5" aria-hidden="true" />
              )}
            </div>

            <p className="text-sm font-medium text-foreground">
              {isUploading
                ? t.medicineForm.imageUploadingLabel(uploadProgress ?? 0)
                : t.medicineForm.imageDropTitle}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t.medicineForm.imageDropHint}
            </p>

            {isUploading && (
              <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-brand-teal-strong transition-all duration-200"
                  style={{ width: `${Math.max(8, uploadProgress ?? 15)}%` }}
                />
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={triggerFilePicker}
              className="mt-4"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              <span>{t.medicineForm.imageChooseButton}</span>
            </Button>
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
