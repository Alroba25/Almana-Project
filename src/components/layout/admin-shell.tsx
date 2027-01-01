'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { authKeys, useAdminSession, useLogoutMutation } from '@/features/auth';
import { useIsMobile } from '@/hooks/use-mobile';
import { setUnauthorizedHandler } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { AdminSidebarContent } from './admin-sidebar';
import { AdminTopbar } from './admin-topbar';

interface AdminShellProps {
  children: ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const { dir, t } = useAdminLocale();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [mobileOpenForPath, setMobileOpenForPath] = useState<string | null>(null);

  const sessionQuery = useAdminSession();
  const logoutMutation = useLogoutMutation();
  const hasRedirectedToLoginRef = useRef(false);
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    isLoggingOutRef.current = logoutMutation.isPending;
  }, [logoutMutation.isPending]);

  useEffect(() => {
    if (sessionQuery.data) {
      hasRedirectedToLoginRef.current = false;
    }
  }, [sessionQuery.data]);

  const redirectToLoginOnce = useCallback(() => {
    if (hasRedirectedToLoginRef.current || isLoggingOutRef.current) {
      return;
    }
    hasRedirectedToLoginRef.current = true;
    void queryClient.cancelQueries({ queryKey: authKeys.all });
    queryClient.removeQueries({ queryKey: authKeys.all });
    router.replace(ROUTES.LOGIN);
  }, [queryClient, router]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      redirectToLoginOnce();
    });
    return () => setUnauthorizedHandler(null);
  }, [redirectToLoginOnce]);

  const isUnauthorized =
    sessionQuery.isError &&
    isApiError(sessionQuery.error) &&
    (sessionQuery.error.status === 401 || sessionQuery.error.status === 403);

  useEffect(() => {
    if (isUnauthorized) {
      redirectToLoginOnce();
    }
  }, [isUnauthorized, redirectToLoginOnce]);

  const isMobileMenuOpen = isMobile && mobileOpenForPath === pathname;

  const handleOpenMobileMenu = useCallback(() => {
    setMobileOpenForPath(pathname);
  }, [pathname]);

  const handleCloseMobileMenu = useCallback(() => {
    setMobileOpenForPath(null);
  }, []);

  const handleToggleCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
  }, []);

  const handleSignOut = useCallback(() => {
    logoutMutation.mutate();
  }, [logoutMutation]);

  if (sessionQuery.isPending || isUnauthorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6">
        <div className="mb-6">
          <BrandLogo theme="light" />
        </div>
        <LoadingState
          title={isUnauthorized ? t.auth.redirectingToSignIn : t.auth.loadingWorkspace}
          description={t.common.pleaseWait}
          className="w-full max-w-sm"
        />
      </div>
    );
  }

  if (sessionQuery.isError || !sessionQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
        <div className="mb-6">
          <BrandLogo theme="light" />
        </div>
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            error={sessionQuery.error}
            title={t.auth.serviceUnavailableTitle}
            onRetry={() => void sessionQuery.refetch()}
          />
          <div className="flex justify-center">
            <Button asChild variant="ghost" size="sm">
              <Link href={ROUTES.LOGIN}>{t.auth.goToSignIn}</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const admin = sessionQuery.data;

  return (
    <div dir={dir} className="min-h-screen bg-background text-foreground">
      {/* Desktop persistent collapsible sidebar */}
      <aside
        aria-label={t.nav.navigationTitle}
        className={cn(
          'no-print hidden lg:fixed lg:inset-y-0 lg:start-0 lg:z-30 lg:block lg:border-e lg:border-sidebar-border lg:transition-[width] lg:duration-200',
          isSidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        )}
      >
        <AdminSidebarContent
          collapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onSignOut={handleSignOut}
          isSigningOut={logoutMutation.isPending}
          showCollapseControl
        />
      </aside>

      {/* Mobile slide-over sheet navigation */}
      <Sheet
        open={isMobileMenuOpen}
        onOpenChange={(open) => {
          setMobileOpenForPath(open ? pathname : null);
        }}
      >
        <SheetContent
          side={dir === 'rtl' ? 'right' : 'left'}
          showCloseButton={false}
          className="no-print border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
        >
          <SheetTitle className="sr-only">{t.nav.navigationTitle}</SheetTitle>
          <SheetDescription className="sr-only">
            {t.nav.navigationDescription}
          </SheetDescription>
          <AdminSidebarContent
            onNavigate={handleCloseMobileMenu}
            onSignOut={handleSignOut}
            isSigningOut={logoutMutation.isPending}
          />
        </SheetContent>
      </Sheet>

      {/* Main workspace column */}
      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding] duration-200 print:ps-0',
          isSidebarCollapsed ? 'lg:ps-[72px]' : 'lg:ps-64'
        )}
      >
        <AdminTopbar
          onOpenMobileMenu={handleOpenMobileMenu}
          admin={admin}
          onSignOut={handleSignOut}
          isSigningOut={logoutMutation.isPending}
        />

        <main className="flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">
            {children}
          </div>
        </main>

        <footer className="no-print border-t border-border bg-card/70">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-4 py-4 sm:px-6 lg:px-8">
            <DeveloperCredit />
          </div>
        </footer>
      </div>
    </div>
  );
}
