'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  MessageSquareHeart,
  RotateCcw,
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
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { LANGUAGE_META } from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { useMedicinesList } from '@/features/medicines/hooks/use-medicines';
import type { FeedbackStatus, RatingValue } from '@/types/feedback';
import { formatDateTime, formatRelativeTime } from '@/utils/format';
import {
  useAdminFeedbackList,
  useUpdateFeedbackStatusMutation,
} from '../hooks/use-feedback';
import { RatingStars } from './rating-stars';

type RatingFilter = 'all' | '5' | '4' | '3' | '2' | '1';
type StatusFilter = 'all' | FeedbackStatus;

function getFeedbackStatusVariant(
  status: FeedbackStatus
): 'warning' | 'success' | 'secondary' {
  if (status === 'reviewed') return 'success';
  if (status === 'hidden') return 'secondary';
  return 'warning';
}

export function FeedbackManagementView() {
  const { locale, t } = useAdminLocale();
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
  const [medicineFilter, setMedicineFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const medicinesQuery = useMedicinesList();
  const feedbackQuery = useAdminFeedbackList({
    rating:
      ratingFilter === 'all' ? undefined : (Number(ratingFilter) as RatingValue),
    medicineId: medicineFilter === 'all' ? undefined : medicineFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    page,
    limit: 15,
  });

  const updateStatusMutation = useUpdateFeedbackStatusMutation();

  const hasFilters =
    ratingFilter !== 'all' ||
    medicineFilter !== 'all' ||
    statusFilter !== 'all';

  const handleResetFilters = () => {
    setRatingFilter('all');
    setMedicineFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const handleChangeStatus = (id: string, status: FeedbackStatus) => {
    setUpdatingId(id);
    updateStatusMutation.mutate(
      { id, status },
      { onSettled: () => setUpdatingId(null) }
    );
  };

  const numberLocale = locale === 'ar' ? 'ar' : 'en-US';
  const summary = feedbackQuery.data?.summary;
  const items = feedbackQuery.data?.items ?? [];
  const pagination = feedbackQuery.data?.pagination;
  const medicines = medicinesQuery.data?.medicines ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.feedback.title}
        description={t.feedback.description}
      />

      {/* Genuine Feedback Analytics Summary */}
      <section
        aria-label={t.feedback.title}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <Card className="gap-3 py-4 lg:col-span-3">
          <CardHeader className="px-5 pb-0">
            <CardDescription className="text-xs font-medium text-muted-foreground">
              {t.feedback.totalSubmissions}
            </CardDescription>
            <CardAction>
              <div className="flex size-9 items-center justify-center rounded-lg border border-brand-primary/15 bg-secondary text-brand-primary dark:text-brand-turquoise">
                <MessageSquareHeart className="size-4" aria-hidden="true" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="px-5 pt-0">
            {feedbackQuery.isPending ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <>
                <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                  {(summary?.totalSubmissions ?? 0).toLocaleString(numberLocale)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.feedback.visibleRatingsCount(
                    (summary?.totalFeedback ?? 0).toLocaleString(numberLocale)
                  )}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="gap-3 py-4 lg:col-span-3">
          <CardHeader className="px-5 pb-0">
            <CardDescription className="text-xs font-medium text-muted-foreground">
              {t.feedback.averageRating}
            </CardDescription>
            <CardAction>
              <div className="flex size-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <Star className="size-4 fill-amber-400" aria-hidden="true" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="px-5 pt-0">
            {feedbackQuery.isPending ? (
              <Skeleton className="h-8 w-24" />
            ) : summary?.averageRating !== null &&
              summary?.averageRating !== undefined ? (
              <>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                    {summary.averageRating.toFixed(1)}
                  </p>
                  <span className="text-xs text-muted-foreground">
                    {t.feedback.outOfFive}
                  </span>
                </div>
                <div className="mt-1.5">
                  <RatingStars rating={summary.averageRating} size="sm" />
                </div>
              </>
            ) : (
              <>
                <p className="font-[var(--font-display)] text-2xl font-bold text-muted-foreground">
                  —
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.feedback.noRatingsYet}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="gap-3 py-4 lg:col-span-2">
          <CardHeader className="px-5 pb-0">
            <CardDescription className="text-xs font-medium text-muted-foreground">
              {t.feedback.pendingReview}
            </CardDescription>
            <CardAction>
              <div className="flex size-9 items-center justify-center rounded-lg border border-brand-turquoise/30 bg-accent text-accent-foreground">
                <Clock className="size-4" aria-hidden="true" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="px-5 pt-0">
            {feedbackQuery.isPending ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <p className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
                  {(summary?.pendingCount ?? 0).toLocaleString(numberLocale)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.feedback.pendingReviewDesc}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="gap-2 py-4 sm:col-span-2 lg:col-span-4">
          <CardContent className="space-y-2 px-5">
            <p className="text-xs font-semibold text-foreground">
              {t.feedback.ratingDistributionTitle}
            </p>
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary?.ratingDistribution?.[star] ?? 0;
              const total = summary?.totalFeedback ?? 0;
              const percent = total > 0 ? Math.round((count / total) * 100) : 0;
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
                  <span className="w-12 shrink-0 text-end font-[var(--font-mono)] text-[11px] text-muted-foreground">
                    {count.toLocaleString(numberLocale)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {/* Filter Bar + Feedback Moderation Table */}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <Select
              value={ratingFilter}
              onValueChange={(value) => {
                setRatingFilter(value as RatingFilter);
                setPage(1);
              }}
            >
              <SelectTrigger
                className="w-full sm:w-40"
                aria-label={t.feedback.filterRatingAria}
              >
                <SelectValue placeholder={t.feedback.filterAllRatings} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.feedback.filterAllRatings}</SelectItem>
                {([5, 4, 3, 2, 1] as const).map((star) => (
                  <SelectItem key={star} value={String(star)}>
                    {t.feedback.starCountLabel(star)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={medicineFilter}
              onValueChange={(value) => {
                setMedicineFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger
                className="w-full sm:w-56"
                aria-label={t.feedback.filterMedicineAria}
              >
                <SelectValue placeholder={t.feedback.filterAllMedicines} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t.feedback.filterAllMedicines}
                </SelectItem>
                {medicines.map((med) => (
                  <SelectItem key={med.id} value={med.id}>
                    {med.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger
                className="w-full sm:w-44"
                aria-label={t.feedback.filterStatusAria}
              >
                <SelectValue placeholder={t.feedback.filterAllStatuses} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t.feedback.filterAllStatuses}
                </SelectItem>
                <SelectItem value="pending">
                  {t.feedback.status.pending}
                </SelectItem>
                <SelectItem value="reviewed">
                  {t.feedback.status.reviewed}
                </SelectItem>
                <SelectItem value="hidden">
                  {t.feedback.status.hidden}
                </SelectItem>
              </SelectContent>
            </Select>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
              >
                {t.common.reset}
              </Button>
            )}
          </div>

          {pagination && !feedbackQuery.isError && (
            <p className="text-xs font-medium text-muted-foreground">
              {t.feedback.countLabel(pagination.total)}
            </p>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {feedbackQuery.isError ? (
            <div className="p-6">
              <ErrorState
                error={feedbackQuery.error}
                title={t.feedback.loadErrorTitle}
                onRetry={() => void feedbackQuery.refetch()}
              />
            </div>
          ) : feedbackQuery.isPending ? (
            <div className="divide-y divide-border p-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-72" />
                  </div>
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-8 w-28" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={MessageSquareHeart}
                title={
                  hasFilters
                    ? t.feedback.emptyFilteredTitle
                    : t.feedback.emptyTitle
                }
                description={
                  hasFilters
                    ? t.feedback.emptyFilteredDesc
                    : t.feedback.emptyDesc
                }
                action={
                  hasFilters ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetFilters}
                    >
                      {t.medicines.clearFilters}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t.feedback.colMedicine}</TableHead>
                    <TableHead>{t.feedback.colRating}</TableHead>
                    <TableHead>{t.feedback.colComment}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t.feedback.colLanguage}
                    </TableHead>
                    <TableHead>{t.feedback.colStatus}</TableHead>
                    <TableHead className="hidden lg:table-cell">
                      {t.feedback.colSubmitted}
                    </TableHead>
                    <TableHead className="text-end">
                      {t.feedback.colActions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const langMeta = LANGUAGE_META[item.language];
                    const isUpdating = updatingId === item.id;

                    return (
                      <TableRow key={item.id}>
                        <TableCell className="max-w-[200px] whitespace-normal">
                          {item.medicineId ? (
                            <Link
                              href={ROUTES.medicineDetail(item.medicineId)}
                              className="block font-semibold text-foreground transition-colors hover:text-brand-turquoise-strong"
                            >
                              {item.medicineName}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">
                              {t.dashboard.deletedMedicine}
                            </span>
                          )}
                          {item.medicineGenericName && (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {item.medicineGenericName}
                            </p>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <RatingStars
                              rating={item.rating}
                              label={t.feedback.starCountLabel(item.rating)}
                            />
                            <span className="font-[var(--font-mono)] text-xs font-semibold text-foreground">
                              {item.rating}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="max-w-[340px] whitespace-normal">
                          {item.comment ? (
                            <p
                              dir={langMeta.dir}
                              className="line-clamp-3 text-sm leading-relaxed text-foreground"
                            >
                              {item.comment}
                            </p>
                          ) : (
                            <span className="text-xs italic text-muted-foreground">
                              {t.feedback.noComment}
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="hidden md:table-cell">
                          <Badge variant="teal">
                            {t.languageNames[item.language]}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <Badge variant={getFeedbackStatusVariant(item.status)}>
                            {t.feedback.status[item.status]}
                          </Badge>
                        </TableCell>

                        <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                          <span title={formatDateTime(item.createdAt, locale)}>
                            {formatRelativeTime(item.createdAt, locale)}
                          </span>
                        </TableCell>

                        <TableCell className="text-end">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {item.status !== 'reviewed' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isUpdating}
                                onClick={() =>
                                  handleChangeStatus(item.id, 'reviewed')
                                }
                              >
                                {isUpdating ? (
                                  <Loader2
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CheckCircle2
                                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{t.feedback.markReviewed}</span>
                              </Button>
                            )}

                            {item.status !== 'hidden' ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isUpdating}
                                onClick={() =>
                                  handleChangeStatus(item.id, 'hidden')
                                }
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <EyeOff className="size-3.5" aria-hidden="true" />
                                <span>{t.feedback.markHidden}</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isUpdating}
                                onClick={() =>
                                  handleChangeStatus(item.id, 'pending')
                                }
                              >
                                <RotateCcw
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>{t.feedback.markPending}</span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-6">
                  <span>
                    {t.feedback.pageOf(pagination.page, pagination.totalPages)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    >
                      {t.feedback.previousPage}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= pagination.totalPages}
                      onClick={() =>
                        setPage((prev) =>
                          Math.min(pagination.totalPages, prev + 1)
                        )
                      }
                    >
                      {t.feedback.nextPage}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
