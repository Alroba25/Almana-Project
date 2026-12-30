import type { ListAdminFeedbackParams } from '@/types/feedback';

export const feedbackKeys = {
  all: ['admin', 'feedback'] as const,
  lists: () => [...feedbackKeys.all, 'list'] as const,
  list: (params?: ListAdminFeedbackParams) =>
    [...feedbackKeys.lists(), params ?? {}] as const,
} as const;
