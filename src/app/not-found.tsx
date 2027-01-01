import { cookies } from 'next/headers';
import Link from 'next/link';
import { Compass, Home, LogIn } from 'lucide-react';
import { BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { MotionWrapper } from '@/components/common/motion-wrapper';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ROUTES } from '@/constants/routes';
import {
  ADMIN_LOCALE_COOKIE_NAME,
  DEFAULT_ADMIN_LOCALE,
  getAdminDictionary,
  getAdminDirection,
  isAdminLocale,
} from '@/i18n';

export default async function NotFound() {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(ADMIN_LOCALE_COOKIE_NAME)?.value;
  const locale = isAdminLocale(rawLocale) ? rawLocale : DEFAULT_ADMIN_LOCALE;
  const dir = getAdminDirection(locale);
  const t = getAdminDictionary(locale);

  return (
    <div
      dir={dir}
      className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12"
    >
      <div className="mb-8">
        <Link href={ROUTES.DASHBOARD}>
          <BrandLogo theme="light" />
        </Link>
      </div>

      <MotionWrapper className="w-full max-w-lg">
        <Card className="overflow-hidden border-t-2 border-t-brand-turquoise/80 shadow-[var(--shadow-clinical-lg)]">
          <CardContent className="flex flex-col items-center px-6 py-8 text-center sm:px-10">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-brand-turquoise/25 bg-accent text-accent-foreground">
              <Compass className="size-6" aria-hidden="true" />
            </div>

            <Badge variant="teal" className="mb-3 font-[var(--font-mono)]">
              404
            </Badge>

            <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
              {t.errors.notFoundTitle}
            </h1>

            <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {t.errors.notFoundDescription}
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              <Button asChild>
                <Link href={ROUTES.DASHBOARD}>
                  <Home className="size-4" aria-hidden="true" />
                  <span>{t.errors.returnToDashboard}</span>
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={ROUTES.LOGIN}>
                  <LogIn className="size-4" aria-hidden="true" />
                  <span>{t.errors.staffSignIn}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </MotionWrapper>

      <footer className="mt-10 text-center">
        <DeveloperCredit />
      </footer>
    </div>
  );
}
