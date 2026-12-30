'use client';

import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAdminLocale } from '@/context/admin-locale-context';
import { cn } from '@/lib/utils';

interface AdminLanguageSwitcherProps {
  className?: string;
}

export function AdminLanguageSwitcher({ className }: AdminLanguageSwitcherProps) {
  const { locale, setLocale, t } = useAdminLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t.common.switchLanguage}
          className={cn('h-8 gap-1.5 px-2.5 text-xs font-medium', className)}
        >
          <Globe className="size-3.5 text-brand-teal-strong" aria-hidden="true" />
          <span>{locale === 'ar' ? 'العربية' : 'EN'}</span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem
          onSelect={() => setLocale('en')}
          className={cn(locale === 'en' && 'bg-accent text-accent-foreground font-semibold')}
        >
          <span>English</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => setLocale('ar')}
          className={cn(locale === 'ar' && 'bg-accent text-accent-foreground font-semibold')}
        >
          <span dir="rtl">العربية</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
