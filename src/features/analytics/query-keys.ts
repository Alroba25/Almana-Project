export const analyticsKeys = {
  all: ['analytics'] as const,
  overview: () => [...analyticsKeys.all, 'overview'] as const,
  scanTrends: (range?: string) => [...analyticsKeys.all, 'scan-trends', range ?? 'default'] as const,
} as const;
