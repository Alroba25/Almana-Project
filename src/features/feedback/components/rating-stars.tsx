import { Star } from 'lucide-react';
import { FEEDBACK_RATINGS } from '@/constants/feedback';
import { cn } from '@/lib/utils';

interface RatingStarsProps {
  rating: number;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

export function RatingStars({
  rating,
  size = 'sm',
  label,
  className,
}: RatingStarsProps) {
  const iconClass = size === 'md' ? 'size-4' : 'size-3.5';
  const rounded = Math.round(rating);

  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={label ?? `${rating} / 5`}
    >
      {FEEDBACK_RATINGS.map((star) => (
        <Star
          key={star}
          className={cn(
            iconClass,
            star <= rounded
              ? 'fill-amber-400 text-amber-500'
              : 'text-muted-foreground/30'
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
