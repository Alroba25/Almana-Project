import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AlmanaSymbol, BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { Badge } from '@/components/ui/badge';

interface PublicShellProps {
  children: ReactNode;
  badgeLabel?: string;
  disclaimer?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
}

export function PublicShell({
  children,
  badgeLabel = 'Patient Medicine Guide',
  disclaimer = 'This medication information is provided by Almana Hospital Pharmacy. Always follow your prescribing doctor or pharmacist’s instructions.',
  dir = 'ltr',
}: PublicShellProps) {
  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-t-[3px] border-t-brand-turquoise border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-[68px] w-full max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLogo theme="light" compact />
          <Badge variant="teal" className="px-3 py-1">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>{badgeLabel}</span>
          </Badge>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </div>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-2.5 px-4 py-6 text-center sm:px-6">
          <AlmanaSymbol color="#08B3AB" className="size-6 opacity-80" />
          <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
            {disclaimer}
          </p>
          <DeveloperCredit className="pt-1" />
        </div>
      </footer>
    </div>
  );
}
