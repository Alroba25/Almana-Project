'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Clock,
  Languages,
  MessageSquareHeart,
  Pill,
  Plus,
  QrCode,
  ScanLine,
  Star,
} from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
} from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { RatingStars } from '@/features/feedback/components/rating-stars';
import { formatDateTime, formatRelativeTime, truncateText } from '@/utils/format';
import { useAnalyticsOverview } from '../hooks/use-analytics';

const ScansBarChart = dynamic(
  () => import('./scans-bar-chart').then((mod) => mod.ScansBarChart),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
  }
);

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-xl lg:col-span-8" />
        <Skeleton className="h-80 rounded-xl lg:col-span-4" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

export function DashboardOverview() {
  const { locale, t } = useAdminLocale();
  const analyticsQuery = useAnalyticsOverview(10);

  const header = (
    <PageHeader
      title={t.dashboard.title}
      description={t.dashboard.description}
      actions={
        <>
          <Button asChild variant="outline">
            <Link href={ROUTES.MEDICINES}>{t.dashboard.viewMedicines}</Link>
          </Button>
          <Button asChild>
            <Link href={ROUTES.MEDICINE_NEW}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t.common.addMedicine}</span>
            </Link>
          </Button>
        </>
      }
    />
  );

  if (analyticsQuery.isPending) {
    return (
      <div>
        {header}
        <DashboardSkeleton />
      </div>
    );
  }

  if (analyticsQuery.isError || !analyticsQuery.data) {
    return (
      <div>
        {header}
        <ErrorState
          error={analyticsQuery.error}
          title={t.dashboard.loadErrorTitle}
          onRetry={() => void analyticsQuery.refetch()}
        />
      </div>
    );
  }

  const { summary, scansByLanguage, scansPerMedicine, recentScans, feedback } =
    analyticsQuery.data;

  const feedbackTotalSubmissions = feedback?.totalSubmissions ?? 0;
  const feedbackVisibleCount = feedback?.totalFeedback ?? 0;
  const feedbackAverageRating = feedback?.averageRating ?? null;
  const feedbackDistribution = feedback?.ratingDistribution ?? {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  const recentFeedback = feedback?.recentFeedback ?? [];

  const activeShare =
    summary.totalMedicines > 0
      ? Math.round((summary.activeMedicines / summary.totalMedicines) * 100)
      : 0;

  const latestScan = recentScans[0] ?? null;

  const chartData = scansPerMedicine.slice(0, 8).map((item) => ({
    name: truncateText(item.medicineName, 18),
    fullName: item.medicineName,
    genericName: item.genericName,
    scans: item.scanCount,
  }));

  const hasChartActivity = chartData.some((item) => item.scans > 0);
  const numberLocale = locale === 'ar' ? 'ar' : 'en-US';

  return (
    <div>
      {header}

      <div className="space-y-6">
        {/* KPI Summary Cards */}
        <section aria-label={t.dashboard.title} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="gap-3 py-4 transition-colors hover:border-brand-turquoise/40">
            <CardHeader className="px-5 pb-0">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                {t.dashboard.totalMedicines}
              </CardDescription>
              <CardAction>
                <div className="flex size-9 items-center justify-center rounded-lg border border-brand-primary/15 bg-secondary text-brand-primary dark:text-brand-turquoise">
                  <Pill className="size-4" aria-hidden="true" />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="px-5 pt-0">
              <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                {summary.totalMedicines.toLocaleString(numberLocale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.dashboard.activeInRegistry(
                  summary.activeMedicines.toLocaleString(numberLocale)
                )}
              </p>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 transition-colors hover:border-brand-turquoise/40">
            <CardHeader className="px-5 pb-0">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                {t.dashboard.activeQrLabels}
              </CardDescription>
              <CardAction>
                <div className="flex size-9 items-center justify-center rounded-lg border border-brand-turquoise/30 bg-accent text-accent-foreground">
                  <QrCode className="size-4" aria-hidden="true" />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="px-5 pt-0">
              <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                {summary.activeMedicines.toLocaleString(numberLocale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.totalMedicines > 0
                  ? t.dashboard.percentOfRegistered(activeShare)
                  : t.dashboard.noMedicinesAddedYet}
              </p>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 transition-colors hover:border-brand-turquoise/40">
            <CardHeader className="px-5 pb-0">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                {t.dashboard.totalScans}
              </CardDescription>
              <CardAction>
                <div className="flex size-9 items-center justify-center rounded-lg border border-brand-primary/15 bg-secondary text-brand-primary dark:text-brand-turquoise">
                  <ScanLine className="size-4" aria-hidden="true" />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="px-5 pt-0">
              <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                {summary.totalScans.toLocaleString(numberLocale)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.dashboard.recordedAllLanguages}
              </p>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 transition-colors hover:border-brand-turquoise/40">
            <CardHeader className="px-5 pb-0">
              <CardDescription className="text-xs font-medium text-muted-foreground">
                {t.dashboard.recentScans}
              </CardDescription>
              <CardAction>
                <div className="flex size-9 items-center justify-center rounded-lg border border-brand-turquoise/30 bg-accent text-accent-foreground">
                  <Activity className="size-4" aria-hidden="true" />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="px-5 pt-0">
              <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                {recentScans.length.toLocaleString(numberLocale)}
              </p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {latestScan?.scannedAt
                  ? t.dashboard.latestScan(
                      formatRelativeTime(latestScan.scannedAt, locale)
                    )
                  : t.dashboard.noScansRecordedYet}
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Scans Per Medicine Chart + Language Distribution */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="border-b border-border">
              <div>
                <CardTitle>{t.dashboard.scansPerMedicineTitle}</CardTitle>
                <CardDescription className="mt-1">
                  {t.dashboard.scansPerMedicineDesc}
                </CardDescription>
              </div>
              <CardAction>
                <Button asChild variant="outline" size="sm">
                  <Link href={ROUTES.MEDICINES}>{t.dashboard.allMedicines}</Link>
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent>
              {chartData.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title={t.dashboard.emptyNoMedicinesTitle}
                  description={t.dashboard.emptyNoMedicinesDesc}
                  action={
                    <Button asChild size="sm">
                      <Link href={ROUTES.MEDICINE_NEW}>
                        <Plus className="size-4" aria-hidden="true" />
                        <span>{t.common.addMedicine}</span>
                      </Link>
                    </Button>
                  }
                />
              ) : !hasChartActivity ? (
                <EmptyState
                  icon={ScanLine}
                  title={t.dashboard.emptyNoScansTitle}
                  description={t.dashboard.emptyNoScansDesc}
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link href={ROUTES.MEDICINES}>{t.dashboard.viewMedicines}</Link>
                    </Button>
                  }
                />
              ) : (
                <ScansBarChart
                  data={chartData}
                  numberLocale={numberLocale}
                  scansLabel={t.dashboard.scansLabel}
                />
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="border-b border-border">
              <div className="flex items-center gap-2">
                <Languages className="size-4 text-brand-teal-strong" aria-hidden="true" />
                <CardTitle>{t.dashboard.scansByLanguageTitle}</CardTitle>
              </div>
              <CardDescription className="mt-1">
                {t.dashboard.scansByLanguageDesc}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const meta = LANGUAGE_META[lang];
                const count = scansByLanguage[lang] ?? 0;
                const percent =
                  summary.totalScans > 0
                    ? Math.round((count / summary.totalScans) * 100)
                    : 0;

                return (
                  <div key={lang} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {t.languageNames[lang]}
                        {meta.nativeName !== t.languageNames[lang] ? (
                          <span className="ms-1.5 text-muted-foreground">
                            {meta.nativeName}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-[var(--font-mono)] text-muted-foreground">
                        {count.toLocaleString(numberLocale)} ({percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand-teal transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </section>

        {/* Recent Scans Activity Table */}
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b border-border py-4">
            <div>
              <CardTitle>{t.dashboard.recentScansTitle}</CardTitle>
              <CardDescription className="mt-1">
                {t.dashboard.recentScansDesc}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {recentScans.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock}
                  title={t.dashboard.emptyRecentTitle}
                  description={t.dashboard.emptyRecentDesc}
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-start">{t.dashboard.colMedicine}</TableHead>
                    <TableHead className="text-start">{t.dashboard.colLanguage}</TableHead>
                    <TableHead className="text-end">{t.dashboard.colScanned}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentScans.map((scan) => (
                    <TableRow key={scan.id}>
                      <TableCell className="font-medium text-foreground">
                        {scan.medicineId ? (
                          <Link
                            href={ROUTES.medicineDetail(scan.medicineId)}
                            className="transition-colors hover:text-brand-teal-strong"
                          >
                            {scan.medicineName}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            {t.dashboard.deletedMedicine}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="teal">
                          {t.languageNames[scan.language] ?? scan.language.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end text-xs text-muted-foreground">
                        <span title={formatDateTime(scan.scannedAt, locale)}>
                          {formatRelativeTime(scan.scannedAt, locale)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Patient Feedback Analytics & Recent Submissions */}
        <section
          aria-label={t.feedback.title}
          className="grid gap-6 lg:grid-cols-12"
        >
          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-border">
              <div className="flex items-center gap-2">
                <MessageSquareHeart
                  className="size-4 text-brand-turquoise-strong"
                  aria-hidden="true"
                />
                <CardTitle>{t.feedback.title}</CardTitle>
              </div>
              <CardDescription className="mt-1">
                {t.feedback.ratingDistributionDesc}
              </CardDescription>
              <CardAction>
                <Button asChild variant="outline" size="sm">
                  <Link href={ROUTES.FEEDBACK}>{t.feedback.manageFeedback}</Link>
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.feedback.averageRating}
                  </p>
                  {feedbackAverageRating !== null ? (
                    <>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="font-[var(--font-display)] text-2xl font-bold text-foreground">
                          {feedbackAverageRating.toFixed(1)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {t.feedback.outOfFive}
                        </span>
                      </div>
                      <div className="mt-1">
                        <RatingStars rating={feedbackAverageRating} size="sm" />
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                      —
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.feedback.totalSubmissions}
                  </p>
                  <p className="mt-1 font-[var(--font-display)] text-2xl font-bold text-foreground">
                    {feedbackTotalSubmissions.toLocaleString(numberLocale)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {feedbackTotalSubmissions > 0
                      ? t.feedback.visibleRatingsCount(
                          feedbackVisibleCount.toLocaleString(numberLocale)
                        )
                      : t.feedback.noRatingsYet}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = feedbackDistribution[star] ?? 0;
                  const percent =
                    feedbackVisibleCount > 0
                      ? Math.round((count / feedbackVisibleCount) * 100)
                      : 0;
                  return (
                    <div key={star} className="flex items-center gap-2.5 text-xs">
                      <span className="inline-flex w-10 shrink-0 items-center gap-1 font-[var(--font-mono)] font-medium text-foreground">
                        <span>{star}</span>
                        <Star
                          className="size-3 fill-amber-400 text-amber-500"
                          aria-hidden="true"
                        />
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-brand-turquoise transition-all duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className="w-16 shrink-0 text-end font-[var(--font-mono)] text-[11px] text-muted-foreground">
                        {count.toLocaleString(numberLocale)} ({percent}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 overflow-hidden py-0 lg:col-span-7">
            <CardHeader className="border-b border-border py-4">
              <div>
                <CardTitle>{t.feedback.recentFeedbackTitle}</CardTitle>
                <CardDescription className="mt-1">
                  {t.feedback.recentFeedbackDesc}
                </CardDescription>
              </div>
              <CardAction>
                <Button asChild variant="outline" size="sm">
                  <Link href={ROUTES.FEEDBACK}>{t.feedback.manageFeedback}</Link>
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="p-0">
              {recentFeedback.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={MessageSquareHeart}
                    title={t.feedback.emptyTitle}
                    description={t.feedback.emptyDesc}
                  />
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {recentFeedback.slice(0, 5).map((entry) => {
                    const langMeta = LANGUAGE_META[entry.language];
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-muted/30"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {entry.medicineId ? (
                              <Link
                                href={ROUTES.medicineDetail(entry.medicineId)}
                                className="text-sm font-semibold text-foreground transition-colors hover:text-brand-turquoise-strong"
                              >
                                {entry.medicineName}
                              </Link>
                            ) : (
                              <span className="text-sm font-medium text-muted-foreground">
                                {t.dashboard.deletedMedicine}
                              </span>
                            )}
                            <RatingStars
                              rating={entry.rating}
                              label={t.feedback.starCountLabel(entry.rating)}
                            />
                            <Badge variant="teal">
                              {t.languageNames[entry.language]}
                            </Badge>
                          </div>

                          <span
                            className="text-xs text-muted-foreground"
                            title={formatDateTime(entry.createdAt, locale)}
                          >
                            {formatRelativeTime(entry.createdAt, locale)}
                          </span>
                        </div>

                        {entry.comment ? (
                          <p
                            dir={langMeta.dir}
                            className="line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                          >
                            {entry.comment}
                          </p>
                        ) : (
                          <p className="text-xs italic text-muted-foreground/75">
                            {t.feedback.noComment}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
