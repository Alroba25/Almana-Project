import { cn } from '@/lib/utils';

export const DEVELOPER_PORTFOLIO_URL = 'https://alrob3-portfolio.vercel.app';

interface DeveloperCreditProps {
  className?: string;
}

export function DeveloperCredit({ className }: DeveloperCreditProps) {
  return (
    <p dir="ltr" className={cn('text-xs text-muted-foreground', className)}>
      Development By{' '}
      <a
        href={DEVELOPER_PORTFOLIO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-brand-primary underline-offset-4 transition-colors hover:text-brand-turquoise-strong hover:underline dark:text-brand-turquoise"
      >
        Alrob3
      </a>
    </p>
  );
}
