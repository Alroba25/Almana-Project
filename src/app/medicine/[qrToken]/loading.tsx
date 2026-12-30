import { PublicShell } from '@/components/layout/public-shell';
import { Skeleton } from '@/components/ui/skeleton';

export default function PublicMedicineLoading() {
  return (
    <PublicShell>
      <div role="status" aria-label="Loading medicine guide" className="space-y-5">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    </PublicShell>
  );
}
