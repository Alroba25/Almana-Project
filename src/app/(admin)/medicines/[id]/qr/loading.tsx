import { Skeleton } from '@/components/ui/skeleton';

export default function MedicineQrLoading() {
  return (
    <div role="status" aria-label="Loading QR label" className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Skeleton className="mx-auto h-[460px] max-w-md rounded-xl" />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
