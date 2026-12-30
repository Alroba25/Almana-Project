'use client';

import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AdminLocaleProvider, useAdminLocale } from '@/context/admin-locale-context';
import type { AdminLocale } from '@/i18n';
import { createQueryClient } from '@/lib/query-client';

function LocalizedToaster() {
  const { dir } = useAdminLocale();
  return <Toaster position="bottom-right" dir={dir} />;
}

interface AppProvidersProps {
  initialLocale: AdminLocale;
  children: ReactNode;
}

export function AppProviders({ initialLocale, children }: AppProvidersProps) {
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <AdminLocaleProvider initialLocale={initialLocale}>
        <QueryClientProvider client={queryClient}>
          <MotionConfig reducedMotion="user">
            <TooltipProvider>
              {children}
              <LocalizedToaster />
            </TooltipProvider>
          </MotionConfig>
        </QueryClientProvider>
      </AdminLocaleProvider>
    </ThemeProvider>
  );
}
