'use client';

import { useDeferredValue, useState } from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  Eye,
  MoreHorizontal,
  Pencil,
  Pill,
  Plus,
  QrCode,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/constants/languages';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { cn } from '@/lib/utils';
import type { AdminMedicine } from '@/types/medicine';
import { formatDate } from '@/utils/format';
import {
  useDeleteMedicineMutation,
  useMedicinesList,
} from '../hooks/use-medicines';
import { DeleteMedicineDialog } from './delete-medicine-dialog';

type StatusFilter = 'all' | 'active' | 'inactive';

const MEDICINES_PAGE_SIZE = 15;

function hasTranslationContent(
  medicine: AdminMedicine,
  lang: SupportedLanguage
): boolean {
  const entry = medicine.translations[lang];
  return Boolean(
    entry.name.trim() ||
      entry.description.trim() ||
      entry.indications.trim() ||
      entry.usageInstructions.trim() ||
      entry.warnings.trim() ||
      entry.sideEffects.trim()
  );
}

function countAudioTracks(medicine: AdminMedicine): number {
  return SUPPORTED_LANGUAGES.filter((lang) => {
    const meta = medicine.audioMeta?.[lang];
    return meta ? meta.status === 'ready' && Boolean(meta.url) : Boolean(medicine.audioFiles[lang]);
  }).length;
}

export function MedicinesListView() {
  const { locale, t } = useAdminLocale();
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<AdminMedicine | null>(null);

  const deferredSearch = useDeferredValue(searchInput.trim());

  const queryParams = {
    search: deferredSearch || undefined,
    isActive:
      statusFilter === 'active'
        ? ('true' as const)
        : statusFilter === 'inactive'
          ? ('false' as const)
          : undefined,
  };

  const medicinesQuery = useMedicinesList(queryParams);
  const deleteMutation = useDeleteMedicineMutation();

  const medicines = medicinesQuery.data?.medicines ?? [];
  const totalCount = medicinesQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(medicines.length / MEDICINES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedMedicines = medicines.slice(
    (safePage - 1) * MEDICINES_PAGE_SIZE,
    safePage * MEDICINES_PAGE_SIZE
  );
  const hasFilters = Boolean(deferredSearch) || statusFilter !== 'all';

  const handleClearFilters = () => {
    setSearchInput('');
    setStatusFilter('all');
    setPage(1);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
    });
  };

  return (
    <>
      <PageHeader
        title={t.medicines.title}
        description={t.medicines.description}
        actions={
          <Button asChild>
            <Link href={ROUTES.MEDICINE_NEW}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t.common.addMedicine}</span>
            </Link>
          </Button>
        }
      />

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setPage(1);
                }}
                placeholder={t.medicines.searchPlaceholder}
                aria-label={t.medicines.searchAria}
                className="h-9 ps-9 pe-8"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setPage(1);
                  }}
                  aria-label={t.medicines.clearSearch}
                  className="absolute top-1/2 end-2.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-44" aria-label={t.medicines.filterStatusAria}>
                <SelectValue placeholder={t.medicines.filterAll} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.medicines.filterAll}</SelectItem>
                <SelectItem value="active">{t.medicines.filterActive}</SelectItem>
                <SelectItem value="inactive">{t.medicines.filterInactive}</SelectItem>
              </SelectContent>
            </Select>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="self-start sm:self-auto"
              >
                {t.common.reset}
              </Button>
            )}
          </div>

          {!medicinesQuery.isPending && !medicinesQuery.isError && (
            <p className="text-xs font-medium text-muted-foreground">
              {t.medicines.countLabel(totalCount)}
            </p>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {medicinesQuery.isError ? (
            <div className="p-6">
              <ErrorState
                error={medicinesQuery.error}
                title={t.medicines.loadListError}
                onRetry={() => void medicinesQuery.refetch()}
              />
            </div>
          ) : medicinesQuery.isPending ? (
            <div className="divide-y divide-border p-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <Skeleton className="hidden h-5 w-28 sm:block" />
                  <Skeleton className="hidden h-5 w-16 md:block" />
                  <Skeleton className="h-8 w-20" />
                </div>
              ))}
            </div>
          ) : medicines.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Pill}
                title={
                  hasFilters
                    ? t.medicines.emptyNoResultsTitle
                    : t.medicines.emptyRegistryTitle
                }
                description={
                  hasFilters
                    ? t.medicines.emptyNoResultsDesc
                    : t.medicines.emptyRegistryDesc
                }
                action={
                  hasFilters ? (
                    <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                      {t.medicines.clearFilters}
                    </Button>
                  ) : (
                    <Button asChild size="sm">
                      <Link href={ROUTES.MEDICINE_NEW}>
                        <Plus className="size-4" aria-hidden="true" />
                        <span>{t.common.addMedicine}</span>
                      </Link>
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-start">{t.medicines.colMedicine}</TableHead>
                  <TableHead className="text-start">{t.medicines.colLanguages}</TableHead>
                  <TableHead className="hidden text-start md:table-cell">{t.medicines.colAudio}</TableHead>
                  <TableHead className="text-start">{t.medicines.colStatus}</TableHead>
                  <TableHead className="hidden text-start sm:table-cell">{t.medicines.colUpdated}</TableHead>
                  <TableHead className="text-end">{t.medicines.colActions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedMedicines.map((medicine) => {
                  const audioCount = countAudioTracks(medicine);
                  return (
                    <TableRow key={medicine.id}>
                      <TableCell className="max-w-[280px] whitespace-normal">
                        <div className="flex items-center gap-3">
                          {medicine.image?.url ? (
                            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/30">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={medicine.image.url}
                                alt={medicine.name}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/60 text-muted-foreground">
                              <Pill className="size-4" aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={ROUTES.medicineDetail(medicine.id)}
                              className="block truncate font-semibold text-foreground transition-colors hover:text-brand-teal-strong"
                            >
                              {medicine.name}
                            </Link>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {medicine.genericName}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          {SUPPORTED_LANGUAGES.map((lang) => {
                            const filled = hasTranslationContent(medicine, lang);
                            const meta = LANGUAGE_META[lang];
                            return (
                              <Tooltip key={lang}>
                                <TooltipTrigger asChild>
                                  <span
                                    className={cn(
                                      'inline-flex h-5 items-center rounded border px-1.5 font-[var(--font-mono)] text-[10px] font-semibold',
                                      filled
                                        ? 'border-brand-teal/30 bg-accent text-accent-foreground'
                                        : 'border-border bg-muted/40 text-muted-foreground/60'
                                    )}
                                  >
                                    {meta.shortCode}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {t.languageNames[lang]}:{' '}
                                  {filled ? t.medicines.contentAdded : t.medicines.contentNotAdded}
                                </TooltipContent>
                              </Tooltip>
                            );
                          })}
                        </div>
                      </TableCell>

                      <TableCell className="hidden md:table-cell">
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Volume2
                            className={cn(
                              'size-3.5',
                              audioCount > 0 ? 'text-brand-teal-strong' : 'opacity-40'
                            )}
                            aria-hidden="true"
                          />
                          <span>
                            {audioCount > 0
                              ? t.medicines.audioTracksCount(audioCount)
                              : t.common.none}
                          </span>
                        </span>
                      </TableCell>

                      <TableCell>
                        <Badge variant={medicine.isActive ? 'success' : 'secondary'}>
                          {medicine.isActive ? t.common.active : t.common.inactive}
                        </Badge>
                      </TableCell>

                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                        {formatDate(medicine.updatedAt ?? medicine.createdAt, {}, locale)}
                      </TableCell>

                      <TableCell className="text-end">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button asChild variant="ghost" size="icon-sm">
                                <Link
                                  href={ROUTES.medicineQr(medicine.id)}
                                  aria-label={`${t.medicines.qrLabel} — ${medicine.name}`}
                                >
                                  <QrCode className="size-4" aria-hidden="true" />
                                </Link>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{t.medicines.qrLabel}</TooltipContent>
                          </Tooltip>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`${t.common.actions} — ${medicine.name}`}
                              >
                                <MoreHorizontal className="size-4" aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem asChild>
                                <Link href={ROUTES.medicineDetail(medicine.id)}>
                                  <Eye className="size-4" aria-hidden="true" />
                                  <span>{t.medicines.viewDetails}</span>
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link href={ROUTES.medicineEdit(medicine.id)}>
                                  <Pencil className="size-4" aria-hidden="true" />
                                  <span>{t.medicines.editMedicine}</span>
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link href={ROUTES.medicineQr(medicine.id)}>
                                  <QrCode className="size-4" aria-hidden="true" />
                                  <span>{t.medicines.qrLabel}</span>
                                </Link>
                              </DropdownMenuItem>
                              {medicine.qrCode.token && medicine.isActive && (
                                <DropdownMenuItem asChild>
                                  <Link
                                    href={ROUTES.publicMedicine(medicine.qrCode.token)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink className="size-4" aria-hidden="true" />
                                    <span>{t.medicines.patientView}</span>
                                  </Link>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => setDeleteTarget(medicine)}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                                <span>{t.common.delete}</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {!medicinesQuery.isPending &&
            !medicinesQuery.isError &&
            totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-6">
                <span>{t.feedback.pageOf(safePage, totalPages)}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    {t.feedback.previousPage}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setPage((prev) => Math.min(totalPages, prev + 1))
                    }
                  >
                    {t.feedback.nextPage}
                  </Button>
                </div>
              </div>
            )}
        </CardContent>
      </Card>

      <DeleteMedicineDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        medicineName={deleteTarget?.name ?? ''}
        isDeleting={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
