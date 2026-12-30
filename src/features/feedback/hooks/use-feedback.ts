'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAdminLocale } from '@/context/admin-locale-context';
import { analyticsKeys } from '@/features/analytics/query-keys';
import { notifyError, notifySuccess } from '@/lib/toast';
import { feedbackService } from '@/services/feedback.service';
import type { FeedbackStatus, ListAdminFeedbackParams } from '@/types/feedback';
import { feedbackKeys } from '../query-keys';

export function useAdminFeedbackList(params?: ListAdminFeedbackParams) {
  return useQuery({
    queryKey: feedbackKeys.list(params),
    queryFn: ({ signal }) => feedbackService.list(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useUpdateFeedbackStatusMutation() {
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: FeedbackStatus }) =>
      feedbackService.updateStatus(id, status),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: feedbackKeys.all });
      void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
      notifySuccess(
        t.toasts.feedbackStatusUpdatedTitle,
        t.toasts.feedbackStatusUpdatedDesc(t.feedback.status[data.feedback.status])
      );
    },
    onError: () => {
      notifyError(t.toasts.feedbackStatusError);
    },
  });
}
