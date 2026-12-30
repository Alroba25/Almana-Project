'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/brand-logo';
import { ErrorState } from '@/components/common/error-state';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
} from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { isApiError } from '@/lib/api-error';
import { notifyError, notifySuccess } from '@/lib/toast';
import { formatDate } from '@/utils/format';
import { useMedicineQr } from '../hooks/use-medicines';
import { MedicineNotFoundState } from './medicine-not-found';

interface MedicineQrViewProps {
  id: string;
}

function toSafeFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'almana-qr-label';
}

export function MedicineQrView({ id }: MedicineQrViewProps) {
  const { locale, t } = useAdminLocale();
  const [copied, setCopied] = useState(false);
  const qrQuery = useMedicineQr(id);

  if (qrQuery.isPending) {
    return <PageSkeleton />;
  }

  const isNotFound =
    qrQuery.isError &&
    isApiError(qrQuery.error) &&
    (qrQuery.error.status === 404 || qrQuery.error.status === 400);

  if (isNotFound) {
    return <MedicineNotFoundState />;
  }

  if (qrQuery.isError || !qrQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t.qr.title}
          backHref={ROUTES.medicineDetail(id)}
          backLabel={t.medicines.backToDetails}
        />
        <ErrorState
          error={qrQuery.error}
          title={t.qr.loadErrorTitle}
          onRetry={() => void qrQuery.refetch()}
        />
      </div>
    );
  }

  const { medicineName, qrCode, supportedLanguages } = qrQuery.data;
  const labelLanguages =
    supportedLanguages && supportedLanguages.length > 0
      ? supportedLanguages
      : SUPPORTED_LANGUAGES;
  const filenameBase = `${toSafeFilename(medicineName)}-almana-qr`;
  const patientPath = ROUTES.publicMedicine(qrCode.token);

  const handleDownloadPng = () => {
    try {
      const link = document.createElement('a');
      link.href = qrCode.imageDataUrl;
      link.download = `${filenameBase}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      notifySuccess(t.toasts.pngDownloadedTitle, t.toasts.pngDownloadedDesc);
    } catch {
      notifyError(t.toasts.pngDownloadError);
    }
  };

  const handleDownloadSvg = () => {
    try {
      const blob = new Blob([qrCode.svg], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${filenameBase}.svg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      notifySuccess(t.toasts.svgDownloadedTitle, t.toasts.svgDownloadedDesc);
    } catch {
      notifyError(t.toasts.svgDownloadError);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async () => {
    try {
      const targetUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${patientPath}`
          : qrCode.url;
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      notifySuccess(t.toasts.linkCopiedTitle, t.toasts.linkCopiedDesc);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notifyError(t.toasts.linkCopyError);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={t.qr.title}
          description={t.qr.description(medicineName)}
          backHref={ROUTES.medicineDetail(id)}
          backLabel={t.medicines.backToDetails}
          actions={
            <>
              <Button type="button" variant="outline" onClick={handleDownloadPng}>
                <Download className="size-4" aria-hidden="true" />
                <span>{t.qr.downloadPng}</span>
              </Button>
              <Button type="button" onClick={handlePrint}>
                <Printer className="size-4" aria-hidden="true" />
                <span>{t.qr.printLabel}</span>
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Printable Hospital QR Label Card */}
        <div className="lg:col-span-7">
          <Card className="print-label-card mx-auto max-w-md overflow-hidden border-[#C8DFE3] bg-white py-0 text-[#0C2A32] shadow-[var(--shadow-clinical-lg)]">
            <div
              dir="ltr"
              className="flex items-center justify-between border-b border-[#08B3AB]/30 bg-gradient-to-br from-[#096066] to-[#093946] px-6 py-4 text-white"
            >
              <BrandLogo theme="dark" compact />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1BD4CB]/35 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#B8FAF6]">
                <ShieldCheck className="size-3" aria-hidden="true" />
                <span>{t.qr.patientGuideBadge}</span>
              </span>
            </div>

            <CardContent className="flex flex-col items-center px-6 py-7 text-center">
              <p className="text-xs font-semibold tracking-wider text-[#096066] uppercase">
                {t.qr.scanPromptHeading}
              </p>

              <h2 className="mt-1.5 font-[var(--font-display)] text-xl font-bold tracking-tight text-[#093946]">
                {medicineName}
              </h2>

              <div className="my-5 rounded-2xl border border-[#D4E7EA] bg-white p-3 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrCode.imageDataUrl}
                  alt={`${t.qr.title} — ${medicineName}`}
                  width={256}
                  height={256}
                  className="size-60 object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-medium text-[#375963]">
                {labelLanguages.map((lang, idx) => {
                  const meta = LANGUAGE_META[lang];
                  return (
                    <span key={lang} className="inline-flex items-center gap-1.5">
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span dir={meta.dir}>{meta.nativeName}</span>
                    </span>
                  );
                })}
              </div>

              <p className="mt-3 max-w-xs text-[11px] leading-relaxed text-[#4B6770]">
                {t.qr.scanInstructions}
              </p>

              {qrCode.generatedAt && (
                <p className="mt-4 border-t border-[#E6F1F3] pt-3 text-[11px] text-[#6B878F]">
                  {t.qr.labelIssued(formatDate(qrCode.generatedAt, {}, locale))}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Actions & Usage Panel */}
        <div className="no-print lg:col-span-5">
          <Card>
            <CardHeader className="border-b border-border">
              <div>
                <CardTitle>{t.qr.actionsTitle}</CardTitle>
                <CardDescription className="mt-1">
                  {t.qr.actionsDesc}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              <Button type="button" className="w-full justify-start" onClick={handlePrint}>
                <Printer className="size-4" aria-hidden="true" />
                <span>{t.qr.printAction}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                onClick={handleDownloadPng}
              >
                <Download className="size-4" aria-hidden="true" />
                <span>{t.qr.downloadPngAction}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                onClick={handleDownloadSvg}
              >
                <FileCode2 className="size-4" aria-hidden="true" />
                <span>{t.qr.downloadSvgAction}</span>
              </Button>

              <Separator className="my-2" />

              <Button
                type="button"
                variant="secondary"
                className="w-full justify-start"
                onClick={() => void handleCopyLink()}
              >
                {copied ? (
                  <Check className="size-4 text-brand-teal-strong" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                <span>
                  {copied ? t.qr.linkCopiedAction : t.qr.copyLinkAction}
                </span>
              </Button>

              <Button asChild variant="outline" className="w-full justify-start">
                <Link href={patientPath} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  <span>{t.qr.openPatientPageAction}</span>
                </Link>
              </Button>

              <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
                <div className="mb-1.5 flex items-center gap-1.5">
                  <Badge variant="teal">{t.qr.dispensingTipBadge}</Badge>
                </div>
                {t.qr.dispensingTipText}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
