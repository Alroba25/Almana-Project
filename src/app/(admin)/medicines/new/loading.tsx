import { Skeleton } from '@/components/ui/skeleton';

export default function NewMedicineLoading() {
  return (
    <div role="status" aria-label="Loading medicine form" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
