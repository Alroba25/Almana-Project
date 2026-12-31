'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { isApiError } from '@/lib/api-error';
import { notifyError, notifySuccess } from '@/lib/toast';
import { authService } from '@/services/auth.service';
import type { LoginPayload } from '@/types/auth';
import { authKeys } from '../query-keys';

export function useAdminSession(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: authKeys.me(),
    queryFn: ({ signal }) => authService.getMe(signal),
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: (payload: LoginPayload) => authService.login(payload),
    onMutate: async () => {
      // Prevent any in-flight unauthenticated `/me` check from racing with login
      await queryClient.cancelQueries({ queryKey: authKeys.all });
    },
    onSuccess: (admin) => {
      queryClient.setQueryData(authKeys.me(), admin);
      notifySuccess(t.toasts.signedInTitle, t.toasts.signedInDesc(admin.name));
      router.replace(ROUTES.DASHBOARD);
    },
    onError: (error) => {
      notifyError(error, t.toasts.signInError);
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: () => authService.logout(),
    onMutate: async () => {
      // Cancel all in-flight queries so stale responses cannot repopulate session cache
      await queryClient.cancelQueries();
    },
    onSuccess: () => {
      queryClient.clear();
      notifySuccess(t.toasts.signedOutTitle, t.toasts.signedOutDesc);
      router.replace(ROUTES.LOGIN);
    },
    onError: () => {
      queryClient.clear();
      router.replace(ROUTES.LOGIN);
    },
  });
}
