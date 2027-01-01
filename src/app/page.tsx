import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Globe,
  QrCode,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { AlmanaSymbol, BrandLogo } from '@/components/common/brand-logo';
import { DeveloperCredit } from '@/components/common/developer-credit';
import { JsonLd } from '@/components/common/json-ld';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LANGUAGE_META, SUPPORTED_LANGUAGES } from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { buildHomepageMetadata, getSiteUrl } from '@/lib/seo';
import {
  buildOrganizationJsonLd,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
} from '@/lib/structured-data';

export const metadata: Metadata = buildHomepageMetadata();

const CAPABILITIES = [
  {
    icon: QrCode,
    title: 'Instant QR Access',
    description:
      'Patients scan the QR label on their dispensed medicine to view structured usage instructions and safety warnings immediately.',
  },
  {
    icon: Globe,
    title: 'Four Patient Languages',
    description:
      'Supports Arabic, English, Kurdish, and Hindi with proper right-to-left and left-to-right readability.',
  },
  {
    icon: Volume2,
    title: 'Spoken Audio Guidance',
    description:
      'Language-synchronized audio guidance helps patients listen to approved medication instructions clearly.',
  },
  {
    icon: ShieldCheck,
    title: 'Pharmacist-Reviewed Content',
    description:
      'Translated clinical instructions require pharmacist review and approval before appearing on patient sheets.',
  },
] as const;

export default function HomePage() {
  const siteUrl = getSiteUrl();
  const structuredData = [
    buildOrganizationJsonLd(siteUrl),
    buildWebSiteJsonLd(siteUrl),
    buildWebApplicationJsonLd(siteUrl),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <JsonLd data={structuredData} />

      <header className="sticky top-0 z-20 border-t-[3px] border-t-brand-turquoise border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-[72px] w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLogo theme="light" compact />
          <div className="flex items-center gap-2.5">
            <Button asChild variant="outline" size="sm">
              <Link href={ROUTES.LOGIN}>Staff Sign In</Link>
            </Button>
            <Button asChild size="sm">
              <Link href={ROUTES.DASHBOARD}>
                <span>Pharmacy Portal</span>
                <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-[#072D38] via-[#094857] to-[#096066] text-white">
          <div className="mx-auto grid max-w-5xl gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:items-center">
            <div className="space-y-5 lg:col-span-7">
              <Badge
                variant="teal"
                className="border-[#1BD4CB]/40 bg-[#08B3AB]/20 px-3 py-1 text-[#C9FAF7]"
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                <span>almana | المانع</span>
              </Badge>

              <h1 className="font-[var(--font-display)] text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
                Clear, Multilingual Medicine Guidance via a Single QR Scan
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#DCECEF]">
                almana | المانع helps patients access structured usage instructions,
                important safety warnings, side effects, and spoken audio guidance in
                their preferred language without needing an account or app install.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <span
                    key={lang}
                    dir={LANGUAGE_META[lang].dir}
                    className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white"
                  >
                    {LANGUAGE_META[lang].nativeName}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  asChild
                  variant="teal"
                  size="lg"
                  className="bg-[#08B3AB] text-[#05232A] hover:bg-[#10C5BC]"
                >
                  <Link href={ROUTES.LOGIN}>
                    <span>Open Pharmacy Staff Portal</span>
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="mx-auto max-w-sm rounded-3xl border border-[#1BD4CB]/30 bg-white/10 p-6 backdrop-blur-xs">
                <div className="flex flex-col items-center rounded-2xl bg-white p-6 text-center text-[#093946] shadow-lg">
                  <AlmanaSymbol color="#08B3AB" className="size-16" />
                  <p className="mt-4 font-[var(--font-display)] text-lg font-bold">
                    almana | المانع
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B6770]">
                    Point any smartphone camera at a dispensed Almana QR label to open
                    the patient medicine guide immediately.
                  </p>
                  <div className="mt-4 flex items-center gap-2 rounded-full bg-[#EFF8F8] px-3 py-1 text-[11px] font-semibold text-[#096066]">
                    <QrCode className="size-3.5" aria-hidden="true" />
                    <span>No sign-in required for patients</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-4 sm:grid-cols-2">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="rounded-2xl border-border">
                <CardContent className="flex items-start gap-4 p-5">
                  <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-turquoise/30 bg-accent text-brand-turquoise-strong">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="font-[var(--font-display)] text-base font-semibold text-foreground">
                      {title}
                    </h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-start">
          <div className="flex items-center gap-2.5">
            <AlmanaSymbol color="#08B3AB" className="size-5 opacity-85" />
            <span className="text-xs font-medium text-muted-foreground">
              almana | المانع — Medicine Information Portal
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 sm:items-end">
            <p className="text-xs text-muted-foreground">
              Always follow your prescribing doctor or pharmacist’s instructions.
            </p>
            <DeveloperCredit />
          </div>
        </div>
      </footer>
    </div>
  );
}
