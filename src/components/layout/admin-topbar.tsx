'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Pill,
  Plus,
} from 'lucide-react';
import { AdminLanguageSwitcher } from '@/components/common/admin-language-switcher';
import { ThemeToggle } from '@/components/common/theme-toggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { medicinesKeys, useMedicineDetail } from '@/features/medicines';
import type { AdminUser } from '@/types/auth';
import type {
  ListMedicinesResponseData,
  MedicineQrResponseData,
} from '@/types/medicine';
import { getInitials } from '@/utils/format';

interface AdminTopbarProps {
  onOpenMobileMenu: () => void;
  admin: AdminUser;
  onSignOut: () => void;
  isSigningOut: boolean;
}

interface CrumbSegment {
  readonly label: string;
  readonly href?: string;
  readonly isLoading?: boolean;
}

function parseMedicineIdFromPath(pathname: string): {
  medicineId: string | null;
  subRoute: 'detail' | 'edit' | 'qr' | null;
} {
  const editMatch = /^\/medicines\/([^/]+)\/edit\/?$/.exec(pathname);
  if (editMatch?.[1] && editMatch[1] !== 'new') {
    return { medicineId: decodeURIComponent(editMatch[1]), subRoute: 'edit' };
  }

  const qrMatch = /^\/medicines\/([^/]+)\/qr\/?$/.exec(pathname);
  if (qrMatch?.[1] && qrMatch[1] !== 'new') {
    return { medicineId: decodeURIComponent(qrMatch[1]), subRoute: 'qr' };
  }

  const detailMatch = /^\/medicines\/([^/]+)\/?$/.exec(pathname);
  if (detailMatch?.[1] && detailMatch[1] !== 'new') {
    return { medicineId: decodeURIComponent(detailMatch[1]), subRoute: 'detail' };
  }

  return { medicineId: null, subRoute: null };
}

export function AdminTopbar({
  onOpenMobileMenu,
  admin,
  onSignOut,
  isSigningOut,
}: AdminTopbarProps) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { t } = useAdminLocale();

  const { medicineId, subRoute } = parseMedicineIdFromPath(pathname);

  // Check existing React Query caches first so breadcrumb resolution never fires duplicate fetches
  let preCachedName: string | null = null;

  if (medicineId) {
    const cachedDetail = queryClient.getQueryData<{ name?: string }>(
      medicinesKeys.detail(medicineId)
    );
    if (cachedDetail?.name) {
      preCachedName = cachedDetail.name;
    } else {
      const cachedQr = queryClient.getQueryData<MedicineQrResponseData>(
        medicinesKeys.qr(medicineId)
      );
      if (cachedQr?.medicineName) {
        preCachedName = cachedQr.medicineName;
      } else {
        const listEntries = queryClient.getQueriesData<ListMedicinesResponseData>({
          queryKey: medicinesKeys.lists(),
        });
        for (const [, listData] of listEntries) {
          const match = listData?.medicines?.find((item) => item.id === medicineId);
          if (match?.name) {
            preCachedName = match.name;
            break;
          }
        }
      }
    }
  }

  // Only fetch detail from Topbar when no cached name exists and we are not on the QR route (which fetches QR metadata)
  const shouldFetchForBreadcrumb =
    Boolean(medicineId) && !preCachedName && subRoute !== 'qr';
  const detailQuery = useMedicineDetail(medicineId ?? '', {
    enabled: shouldFetchForBreadcrumb,
    pollAudio: false,
  });

  const cachedName: string | null = preCachedName ?? detailQuery.data?.name ?? null;
  const isResolvingMedicine =
    shouldFetchForBreadcrumb && !cachedName && detailQuery.isPending;
  const resolvedMedicineLabel =
    cachedName ??
    (detailQuery.isError
      ? t.nav.breadcrumbUnavailable
      : t.nav.breadcrumbMedicineFallback);

  let pageTitle = t.common.appName;
  let breadcrumbs: CrumbSegment[] = [{ label: t.common.appName }];

  if (/^\/dashboard\/?$/.test(pathname)) {
    pageTitle = t.nav.dashboard;
    breadcrumbs = [{ label: t.nav.clinicalPortal }, { label: t.nav.dashboard }];
  } else if (/^\/medicines\/new\/?$/.test(pathname)) {
    pageTitle = t.medicines.newPageTitle;
    breadcrumbs = [
      { label: t.nav.medicines, href: ROUTES.MEDICINES },
      { label: t.nav.breadcrumbNewMedicine },
    ];
  } else if (medicineId && subRoute === 'edit') {
    pageTitle = cachedName ? t.medicines.editPageHeading(cachedName) : t.medicines.editPageTitle;
    breadcrumbs = [
      { label: t.nav.medicines, href: ROUTES.MEDICINES },
      {
        label: resolvedMedicineLabel,
        href: detailQuery.isError ? undefined : ROUTES.medicineDetail(medicineId),
        isLoading: isResolvingMedicine,
      },
      { label: t.nav.breadcrumbEdit },
    ];
  } else if (medicineId && subRoute === 'qr') {
    pageTitle = t.qr.title;
    breadcrumbs = [
      { label: t.nav.medicines, href: ROUTES.MEDICINES },
      {
        label: resolvedMedicineLabel,
        href: detailQuery.isError ? undefined : ROUTES.medicineDetail(medicineId),
        isLoading: isResolvingMedicine,
      },
      { label: t.nav.breadcrumbQrLabel },
    ];
  } else if (medicineId && subRoute === 'detail') {
    pageTitle = cachedName ?? t.medicines.detailPageTitle;
    breadcrumbs = [
      { label: t.nav.medicines, href: ROUTES.MEDICINES },
      {
        label: resolvedMedicineLabel,
        isLoading: isResolvingMedicine,
      },
    ];
  } else if (/^\/medicines\/?$/.test(pathname)) {
    pageTitle = t.nav.medicines;
    breadcrumbs = [{ label: t.nav.clinicalPortal }, { label: t.nav.medicines }];
  } else if (/^\/feedback\/?$/.test(pathname)) {
    pageTitle = t.nav.feedback;
    breadcrumbs = [{ label: t.nav.clinicalPortal }, { label: t.nav.feedback }];
  }

  return (
    <header className="no-print sticky top-0 z-20 flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          aria-label={t.common.openNavigation}
          className="lg:hidden"
        >
          <Menu className="size-4" aria-hidden="true" />
        </Button>

        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"
          >
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <Fragment key={`${index}-${crumb.label}`}>
                  {index > 0 && (
                    <ChevronRight
                      className="size-3 shrink-0 opacity-60 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  )}
                  {crumb.isLoading ? (
                    <Skeleton
                      className="inline-block h-3.5 w-24 align-middle"
                      aria-label={t.common.loading}
                    />
                  ) : crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="max-w-[200px] truncate transition-colors hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={
                        isLast
                          ? 'max-w-[220px] truncate font-medium text-foreground'
                          : 'max-w-[200px] truncate'
                      }
                    >
                      {crumb.label}
                    </span>
                  )}
                </Fragment>
              );
            })}
          </nav>

          {isResolvingMedicine && subRoute === 'detail' ? (
            <Skeleton className="mt-1 h-5 w-40" />
          ) : (
            <p className="truncate font-[var(--font-display)] text-sm font-semibold text-foreground sm:text-base">
              {pageTitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <AdminLanguageSwitcher />
        <ThemeToggle />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-2.5 rounded-full px-1.5 pe-2.5"
              aria-label={t.nav.profileMenuLabel}
            >
              <Avatar className="size-7 ring-1 ring-brand-primary/15">
                <AvatarFallback className="bg-brand-primary text-[11px] font-semibold text-white">
                  {getInitials(admin.name)}
                </AvatarFallback>
              </Avatar>
              <span className="hidden max-w-[140px] truncate text-xs font-medium text-foreground sm:inline">
                {admin.name}
              </span>
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-0.5">
                <p className="truncate text-sm font-semibold text-foreground">
                  {admin.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {admin.email}
                </p>
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href={ROUTES.DASHBOARD}>
                  <LayoutDashboard className="size-4" aria-hidden="true" />
                  <span>{t.nav.dashboard}</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={ROUTES.MEDICINES}>
                  <Pill className="size-4" aria-hidden="true" />
                  <span>{t.nav.medicines}</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={ROUTES.FEEDBACK}>
                  <MessageSquareHeart className="size-4" aria-hidden="true" />
                  <span>{t.nav.feedback}</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={ROUTES.MEDICINE_NEW}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t.nav.addMedicine}</span>
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              variant="destructive"
              disabled={isSigningOut}
              onSelect={() => onSignOut()}
            >
              <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />
              <span>{isSigningOut ? t.common.signingOut : t.common.signOut}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
