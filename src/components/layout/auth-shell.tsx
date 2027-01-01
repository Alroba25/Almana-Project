'use client';

import type { ReactNode } from 'react';
import { Activity, Languages, QrCode, ShieldCheck } from 'lucide-react';
import { AdminLanguageSwitcher } from '@/components/common/admin-language-switcher';
import { AlmanaSymbol, BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { ThemeToggle } from '@/components/common/theme-toggle';
import { useAdminLocale } from '@/context/admin-locale-context';

interface AuthShellProps {
  children: ReactNode;
}

export function AuthShell({ children }: AuthShellProps) {
  const { dir, t } = useAdminLocale();

  const pillars = [
    {
      icon: ShieldCheck,
      title: t.auth.pillarRegistryTitle,
      description: t.auth.pillarRegistryDesc,
    },
    {
      icon: Languages,
      title: t.auth.pillarMultilingualTitle,
      description: t.auth.pillarMultilingualDesc,
    },
    {
      icon: QrCode,
      title: t.auth.pillarQrTitle,
      description: t.auth.pillarQrDesc,
    },
    {
      icon: Activity,
      title: t.auth.pillarInsightsTitle,
      description: t.auth.pillarInsightsDesc,
    },
  ] as const;

  return (
    <div dir={dir} className="flex min-h-screen bg-background">
      {/* Almana institutional clinical panel */}
      <aside className="relative hidden overflow-hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between border-e border-sidebar-border bg-sidebar p-10 xl:p-12 text-sidebar-foreground">
        {/* Subtle geometric Almana floral emblem watermark — clean, restrained identity mark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-24 -bottom-24 opacity-[0.06]"
        >
          <AlmanaSymbol color="#1BD4CB" className="size-[360px]" />
        </div>

        <div className="relative z-10">
          <BrandLogo theme="dark" subtitle={t.common.clinicalMedicineInfo} />
        </div>

        <div className="relative z-10 my-auto py-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#1BD4CB]/30 bg-[#08B3AB]/15 px-3.5 py-1 text-xs font-medium text-[#7EF0EA]">
            <span className="size-1.5 rounded-full bg-[#1BD4CB]" aria-hidden="true" />
            <span>{t.auth.heroBadge}</span>
          </p>

          <h1 className="mt-5 max-w-md font-[var(--font-display)] text-3xl font-bold leading-tight tracking-tight text-white">
            {t.auth.heroTitle}
          </h1>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C6E0E4]">
            {t.auth.heroDescription}
          </p>

          <ul className="mt-8 space-y-4 border-t border-white/12 pt-7">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-[#0F5466] text-[#2AE0D7]">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#B6D4D9]">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/12 pt-6 text-xs text-[#94BCC3]">
          <span>{t.common.appName}</span>
          <span>{t.auth.safetyTag}</span>
        </div>
      </aside>

      {/* Clean Almana authentication canvas */}
      <main className="flex flex-1 flex-col justify-between px-4 py-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <BrandLogo theme="light" compact subtitle={t.common.hospitalPharmacy} />
          </div>
          <div className="ms-auto flex items-center gap-2">
            <AdminLanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">{children}</div>

        <footer className="space-y-1.5 text-center text-xs text-muted-foreground">
          <p>{t.auth.authorizedFooter}</p>
          <DeveloperCredit />
        </footer>
      </main>
    </div>
  );
}
