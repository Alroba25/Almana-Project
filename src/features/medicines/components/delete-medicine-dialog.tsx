'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAdminLocale } from '@/context/admin-locale-context';

interface DeleteMedicineDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medicineName: string;
  isDeleting: boolean;
  onConfirm: () => void;
}

export function DeleteMedicineDialog({
  open,
  onOpenChange,
  medicineName,
  isDeleting,
  onConfirm,
}: DeleteMedicineDialogProps) {
  const { t } = useAdminLocale();

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isDeleting && onOpenChange(nextOpen)}>
      <DialogContent showCloseButton={!isDeleting}>
        <DialogHeader>
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive sm:mx-0">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle>{t.medicines.deleteTitle}</DialogTitle>
          <DialogDescription>
            {t.medicines.deleteDescriptionPrefix}{' '}
            <span className="font-semibold text-foreground">{medicineName}</span>{' '}
            {t.medicines.deleteDescriptionSuffix}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={onConfirm}
          >
            {isDeleting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>{t.medicines.deleting}</span>
              </>
            ) : (
              <span>{t.medicines.deleteConfirm}</span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
