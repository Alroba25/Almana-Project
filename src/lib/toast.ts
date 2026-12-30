import { toast } from 'sonner';
import { getUserFriendlyErrorMessage } from './api-error';

export function notifySuccess(title: string, description?: string): string | number {
  return toast.success(title, description ? { description } : undefined);
}

export function notifyError(
  errorOrTitle: unknown,
  fallback = 'Something went wrong. Please try again.'
): string | number {
  const message =
    typeof errorOrTitle === 'string'
      ? errorOrTitle
      : getUserFriendlyErrorMessage(errorOrTitle, fallback);
  return toast.error(message);
}

export function notifyWarning(title: string, description?: string): string | number {
  return toast.warning(title, description ? { description } : undefined);
}

export function notifyLoading(title: string, description?: string): string | number {
  return toast.loading(title, description ? { description } : undefined);
}

export function dismissToast(id?: string | number): void {
  toast.dismiss(id);
}
