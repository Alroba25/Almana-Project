'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquareHeart,
  Send,
  Star,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_MAX_COMMENT_LENGTH,
  FEEDBACK_RATINGS,
  GOOGLE_MAPS_REVIEW_URL,
} from '@/constants/feedback';
import type { PatientUiStrings, SupportedLanguage } from '@/constants/languages';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { publicMedicinesService } from '@/services/public-medicines.service';
import type { RatingValue } from '@/types/feedback';

const UNSAFE_MARKUP_REGEX =
  /<\s*\/?\s*(script|iframe|object|embed|style|svg|img|link|meta)\b|javascript\s*:|on[a-z]+\s*=/i;

interface PatientFeedbackSectionProps {
  qrToken: string;
  language: SupportedLanguage;
  dir: 'ltr' | 'rtl' | 'auto';
  strings: PatientUiStrings;
}

export function PatientFeedbackSection({
  qrToken,
  language,
  dir,
  strings,
}: PatientFeedbackSectionProps) {
  const [selectedRating, setSelectedRating] = useState<RatingValue | null>(null);
  const [hoveredRating, setHoveredRating] = useState<RatingValue | null>(null);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedRating, setSubmittedRating] = useState<RatingValue | null>(null);

  const isRtl = dir === 'rtl';
  const displayedRating = hoveredRating ?? selectedRating ?? 0;
  const activeRatingDescription =
    displayedRating >= 1 && displayedRating <= 5
      ? strings.feedbackRatingDescriptions[displayedRating - 1]
      : null;

  const handleStarKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentStar: RatingValue
  ) => {
    const increaseKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const decreaseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    if (event.key === increaseKey || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(5, currentStar + 1) as RatingValue;
      setSelectedRating(next);
      setErrorMessage(null);
    } else if (event.key === decreaseKey || event.key === 'ArrowDown') {
      event.preventDefault();
      const prev = Math.max(1, currentStar - 1) as RatingValue;
      setSelectedRating(prev);
      setErrorMessage(null);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSelectedRating(1);
      setErrorMessage(null);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSelectedRating(5);
      setErrorMessage(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!selectedRating) {
      setErrorMessage(strings.feedbackRatingRequired);
      return;
    }

    const trimmedComment = comment.trim();
    if (trimmedComment.length > FEEDBACK_MAX_COMMENT_LENGTH) {
      setErrorMessage(strings.feedbackCommentTooLong);
      return;
    }

    if (trimmedComment && UNSAFE_MARKUP_REGEX.test(trimmedComment)) {
      setErrorMessage(strings.feedbackCommentInvalid);
      return;
    }

    setIsSubmitting(true);
    try {
      await publicMedicinesService.submitFeedback(qrToken, {
        rating: selectedRating,
        comment: trimmedComment || undefined,
        language,
      });
      setSubmittedRating(selectedRating);
    } catch (error) {
      if (isApiError(error) && error.status === 429) {
        setErrorMessage(strings.feedbackRateLimited);
      } else {
        setErrorMessage(strings.feedbackSubmitError);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRating !== null) {
    return (
      <section
        dir={dir}
        aria-label={strings.feedbackHeading}
        data-testid="patient-feedback-section"
        className="space-y-4 rounded-2xl border border-brand-turquoise/35 bg-card p-5 shadow-[var(--shadow-clinical)] sm:p-6"
      >
        <div
          role="status"
          aria-live="polite"
          data-testid="patient-feedback-success"
          className="flex items-start gap-3.5 rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10"
        >
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-[var(--font-display)] text-base font-bold text-emerald-950 dark:text-emerald-200">
              {strings.feedbackSuccessTitle}
            </h2>
            <p className="text-sm leading-relaxed text-emerald-900/90 dark:text-emerald-100/90">
              {strings.feedbackSuccessDesc}
            </p>
            <div
              className="flex items-center gap-1 pt-1"
              aria-label={strings.feedbackStarLabel(submittedRating)}
            >
              {FEEDBACK_RATINGS.map((star) => (
                <Star
                  key={star}
                  className={cn(
                    'size-4',
                    star <= submittedRating
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-emerald-900/20 dark:text-emerald-200/25'
                  )}
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        </div>

        {/* Separate optional external Google Maps Review CTA */}
        <div
          data-testid="google-maps-review-cta"
          className="rounded-xl border border-border bg-muted/35 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-turquoise/30 bg-accent text-brand-turquoise-strong">
              <MapPin className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-[var(--font-display)] text-sm font-semibold text-foreground">
                {strings.googleReviewTitle}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {strings.googleReviewHint}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <Button
              asChild
              variant="outline"
              size="lg"
              className="w-full border-brand-primary/25 bg-card text-brand-primary hover:border-brand-turquoise hover:bg-accent/55 hover:text-brand-primary dark:text-brand-turquoise sm:w-auto"
            >
              <a
                href={GOOGLE_MAPS_REVIEW_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin className="size-4 text-brand-turquoise-strong" aria-hidden="true" />
                <span>{strings.googleReviewButton}</span>
                <ExternalLink className="size-3.5 opacity-75" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      dir={dir}
      aria-label={strings.feedbackHeading}
      data-testid="patient-feedback-section"
      className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-clinical)] sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-brand-turquoise/30 bg-accent text-brand-turquoise-strong">
          <MessageSquareHeart className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-[var(--font-display)] text-base font-bold text-foreground sm:text-lg">
            {strings.feedbackHeading}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {strings.feedbackSubtitle}
          </p>
        </div>
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-5 space-y-4">
        {/* Interactive 1-5 Star Rating */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            {strings.feedbackRatingLabel}
          </p>

          <div
            role="radiogroup"
            aria-label={strings.feedbackRatingLabel}
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            onMouseLeave={() => setHoveredRating(null)}
          >
            {FEEDBACK_RATINGS.map((star) => {
              const isSelected = selectedRating === star;
              const isFilled = star <= displayedRating;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={strings.feedbackStarLabel(star)}
                  disabled={isSubmitting}
                  onClick={() => {
                    setSelectedRating(star);
                    setErrorMessage(null);
                  }}
                  onMouseEnter={() => setHoveredRating(star)}
                  onKeyDown={(event) => handleStarKeyDown(event, star)}
                  className={cn(
                    'inline-flex size-11 items-center justify-center rounded-xl border transition-all outline-none',
                    'focus-visible:border-ring focus-visible:ring-ring/40 focus-visible:ring-[3px]',
                    'disabled:pointer-events-none disabled:opacity-50',
                    isFilled
                      ? 'border-amber-300 bg-amber-50/90 dark:border-amber-500/40 dark:bg-amber-500/15'
                      : 'border-border bg-muted/35 hover:border-brand-turquoise/45 hover:bg-card'
                  )}
                >
                  <Star
                    className={cn(
                      'size-5 transition-transform',
                      isFilled
                        ? 'scale-105 fill-amber-400 text-amber-500'
                        : 'text-muted-foreground/55'
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}

            {activeRatingDescription && (
              <span className="ms-1 text-xs font-medium text-brand-primary dark:text-brand-turquoise">
                {activeRatingDescription}
              </span>
            )}
          </div>
        </div>

        {/* Optional Written Comment */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`feedback-comment-${qrToken}`}
              className="text-xs font-semibold text-foreground"
            >
              {strings.feedbackCommentLabel}
            </label>
            <span className="font-[var(--font-mono)] text-[11px] text-muted-foreground">
              {comment.length} / {FEEDBACK_MAX_COMMENT_LENGTH}
            </span>
          </div>
          <Textarea
            id={`feedback-comment-${qrToken}`}
            dir={dir}
            rows={3}
            maxLength={FEEDBACK_MAX_COMMENT_LENGTH}
            value={comment}
            disabled={isSubmitting}
            placeholder={strings.feedbackCommentPlaceholder}
            onChange={(event) => {
              setComment(event.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            className="min-h-22 resize-y text-sm"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={isSubmitting}
          className="w-full sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>{strings.feedbackSubmittingButton}</span>
            </>
          ) : (
            <>
              <Send className="size-4 rtl:rotate-180" aria-hidden="true" />
              <span>{strings.feedbackSubmitButton}</span>
            </>
          )}
        </Button>
      </form>
    </section>
  );
}
