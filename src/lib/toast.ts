import { toast } from 'sonner';
import { getUserFriendlyErrorMessage } from './api-error';

export interface ToastOptions {
  readonly id?: string | number;
  readonly duration?: number;
}

function buildSonnerOptions(
  description?: string,
  options?: ToastOptions
): { id?: string | number; description?: string; duration?: number } | undefined {
  const payload: { id?: string | number; description?: string; duration?: number } = {};
  if (description) payload.description = description;
  if (options?.id !== undefined) payload.id = options.id;
  if (options?.duration !== undefined) payload.duration = options.duration;
  return Object.keys(payload).length > 0 ? payload : undefined;
}

export function notifySuccess(
  title: string,
  description?: string,
  options?: ToastOptions
): string | number {
  return toast.success(title, buildSonnerOptions(description, options));
}

export function notifyError(
  errorOrTitle: unknown,
  fallback = 'Something went wrong. Please try again.',
  options?: ToastOptions & { readonly description?: string }
): string | number {
  const message =
    typeof errorOrTitle === 'string'
      ? errorOrTitle
      : getUserFriendlyErrorMessage(errorOrTitle, fallback);
  return toast.error(message, buildSonnerOptions(options?.description, options));
}

export function notifyWarning(
  title: string,
  description?: string,
  options?: ToastOptions
): string | number {
  return toast.warning(title, buildSonnerOptions(description, options));
}

export function notifyLoading(
  title: string,
  description?: string,
  options?: ToastOptions
): string | number {
  return toast.loading(title, buildSonnerOptions(description, options));
}

export function dismissToast(id?: string | number): void {
  toast.dismiss(id);
}
