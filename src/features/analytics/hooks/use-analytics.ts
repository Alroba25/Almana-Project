'use client';

import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { analyticsKeys } from '../query-keys';

export function useAnalyticsOverview(limit = 10) {
  return useQuery({
    queryKey: [...analyticsKeys.overview(), limit] as const,
    queryFn: ({ signal }) => analyticsService.getOverview(limit, signal),
  });
}
