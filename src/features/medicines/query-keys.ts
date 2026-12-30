export const medicinesKeys = {
  all: ['medicines'] as const,
  lists: () => [...medicinesKeys.all, 'list'] as const,
  list: (filters?: Record<string, string | number | boolean | undefined>) =>
    [...medicinesKeys.lists(), filters ?? {}] as const,
  details: () => [...medicinesKeys.all, 'detail'] as const,
  detail: (id: string) => [...medicinesKeys.details(), id] as const,
  qr: (id: string) => [...medicinesKeys.detail(id), 'qr'] as const,
  publicByToken: (qrToken: string) => ['public-medicines', qrToken] as const,
} as const;
