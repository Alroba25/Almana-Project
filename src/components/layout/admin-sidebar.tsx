'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/brand-logo';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { cn } from '@/lib/utils';
import type { AdminNavIconKey } from '@/types/navigation';

const NAV_ICONS: Readonly<Record<AdminNavIconKey, LucideIcon>> = {
  dashboard: LayoutDashboard,
  medicines: Pill,
  feedback: MessageSquareHeart,
};

interface AdminSidebarContentProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onSignOut?: () => void;
  isSigningOut?: boolean;
  showCollapseControl?: boolean;
}

export function AdminSidebarContent({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onSignOut,
  isSigningOut = false,
  showCollapseControl = false,
}: AdminSidebarContentProps) {
  const pathname = usePathname();
  const { dir, t } = useAdminLocale();
  const tooltipSide = dir === 'rtl' ? 'left' : 'right';

  const navItems: ReadonlyArray<{
    readonly label: string;
    readonly href: string;
    readonly icon: AdminNavIconKey;
    readonly matchExact: boolean;
  }> = [
    {
      label: t.nav.dashboard,
      href: ROUTES.DASHBOARD,
      icon: 'dashboard',
      matchExact: true,
    },
    {
      label: t.nav.medicines,
      href: ROUTES.MEDICINES,
      icon: 'medicines',
      matchExact: false,
    },
    {
      label: t.nav.feedback,
      href: ROUTES.FEEDBACK,
      icon: 'feedback',
      matchExact: false,
    },
  ];

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-[72px] shrink-0 items-center border-b border-sidebar-border',
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <Link
          href={ROUTES.DASHBOARD}
          onClick={onNavigate}
          aria-label={t.nav.dashboard}
          className="rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <BrandLogo
            theme="dark"
            compact={!collapsed}
            collapsed={collapsed}
          />
        </Link>

        {showCollapseControl && !collapsed && onToggleCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={t.nav.collapseSidebar}
                className="inline-flex size-8 items-center justify-center rounded-lg text-[#9AC2C8] transition-colors hover:bg-white/10 hover:text-white"
              >
                <PanelLeftClose className="size-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side={tooltipSide}>{t.nav.collapseSidebar}</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Primary navigation */}
      <nav
        aria-label={t.nav.navigationTitle}
        className="flex-1 overflow-y-auto px-2.5 py-5"
      >
        <div className="space-y-6">
          <div>
            {!collapsed && (
              <p className="mb-2.5 px-3 text-[11px] font-semibold tracking-wider text-[#8DBAC1] uppercase">
                {t.nav.clinicalWorkspace}
              </p>
            )}

            <ul className="space-y-1">
              {navItems.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const isActive = item.matchExact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

                const navLink = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'group relative flex items-center rounded-lg text-sm font-medium transition-colors duration-150',
                      collapsed
                        ? 'justify-center px-2 py-2.5'
                        : 'gap-3 px-3 py-2.5',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-2xs ring-1 ring-inset ring-white/10'
                        : 'text-[#C6E0E4] hover:bg-white/8 hover:text-white'
                    )}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-sidebar-primary"
                      />
                    )}
                    <Icon
                      className={cn(
                        'size-4 shrink-0 transition-colors',
                        isActive
                          ? 'text-sidebar-primary'
                          : 'text-[#8BB7BE] group-hover:text-white'
                      )}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );

                return (
                  <li key={item.href}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{navLink}</TooltipTrigger>
                        <TooltipContent side={tooltipSide}>{item.label}</TooltipContent>
                      </Tooltip>
                    ) : (
                      navLink
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Quick primary action */}
          <div className="border-t border-sidebar-border pt-4">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href={ROUTES.MEDICINE_NEW}
                    onClick={onNavigate}
                    aria-label={t.nav.addMedicine}
                    className="mx-auto flex size-10 items-center justify-center rounded-lg bg-[#08B3AB]/20 text-[#2DE0D7] ring-1 ring-inset ring-[#1BD4CB]/30 transition-colors hover:bg-[#08B3AB]/30 hover:text-white"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide}>{t.nav.addMedicine}</TooltipContent>
              </Tooltip>
            ) : (
              <Link
                href={ROUTES.MEDICINE_NEW}
                onClick={onNavigate}
                className="flex items-center justify-center gap-2 rounded-lg bg-[#08B3AB]/20 px-3 py-2.5 text-xs font-semibold text-[#B4F8F4] ring-1 ring-inset ring-[#1BD4CB]/30 transition-colors hover:bg-[#08B3AB]/32 hover:text-white"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>{t.nav.addMedicine}</span>
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* Expand trigger when collapsed */}
      {showCollapseControl && collapsed && onToggleCollapse && (
        <div className="flex justify-center border-t border-sidebar-border py-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={t.nav.expandSidebar}
                className="inline-flex size-9 items-center justify-center rounded-lg text-[#B5D6DC] transition-colors hover:bg-white/10 hover:text-white"
              >
                <PanelLeftOpen className="size-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side={tooltipSide}>{t.nav.expandSidebar}</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* Footer sign out action */}
      {onSignOut && (
        <div className="shrink-0 border-t border-sidebar-border p-3">
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={isSigningOut}
                  aria-label={t.common.signOut}
                  className="mx-auto flex size-9 items-center justify-center rounded-lg text-[#B5D6DC] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side={tooltipSide}>{t.common.signOut}</TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              disabled={isSigningOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#C0DCE0] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <LogOut className="size-3.5 text-[#8BB7BE] rtl:rotate-180" aria-hidden="true" />
              <span>{isSigningOut ? t.common.signingOut : t.common.signOut}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
