import { Shield } from 'lucide-react';
import { ATTRIBUTES } from '../../lib/attributes';
import type { ReviewItem } from '../../types/facet';

interface ReviewsSectionProps {
  reviews: ReviewItem[];
  isAdmin: boolean;
  onReportReview: (reviewId: string) => void;
  onModerateReview: (reviewId: string) => void;
  className?: string;
}

export function ReviewsSection({
  reviews,
  isAdmin,
  onReportReview,
  onModerateReview,
  className = '',
}: ReviewsSectionProps) {
  return (
    <section className={`paper sheet px-5 pt-4 pb-3 sm:px-7 sm:pt-6 ${className}`}>
      <header className="flex items-center justify-between gap-2 border-b-[3px] border-[var(--facet-text)] pb-3">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Reviews</h2>
        <span className="font-mono-score text-xl font-bold">
          {reviews.length}
        </span>
      </header>

      {reviews.length === 0 ? (
        <p className="py-6 text-[15px] text-[var(--facet-text-muted)]">
          No written reviews yet. Add an optional review inside the rating editor.
        </p>
      ) : (
        <div className="divide-y divide-[var(--app-edge)]">
          {reviews.map((review) => (
            <article key={review.id} className="space-y-3 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-[var(--facet-text)]">
                    {review.author.isAnonymous ? 'Anonymous' : review.author.displayName}
                  </span>
                  {review.author.isAnonymous && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--app-edge)] bg-[var(--app-status-info-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--app-secondary-fg)]">
                      <Shield aria-hidden="true" className="size-3" />
                      Hidden
                    </span>
                  )}
                  {review.author.isMine && (
                    <span className="rounded-md bg-[var(--app-accent-tint)] px-1.5 py-0.5 text-xs font-semibold text-[var(--app-accent-tint-fg)]">
                      You
                    </span>
                  )}
                </div>

                <time className="text-sm text-[var(--facet-text-muted)]">
                  {new Date(review.updatedAt).toLocaleDateString()}
                </time>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {ATTRIBUTES.map((attr) => (
                  <div key={attr.key} className="flex items-baseline gap-1.5">
                    <div className="text-sm text-[var(--facet-text-muted)]">
                      {attr.shortLabel}
                    </div>
                    <div className="font-mono-score text-lg font-bold text-[var(--facet-text)]">
                      {review.scores[attr.key]}
                    </div>
                  </div>
                ))}
              </div>

              <p
                className={`text-[17px] leading-relaxed [overflow-wrap:anywhere] ${
                  review.moderatedRemoved ? 'italic text-[var(--facet-text-muted)]' : 'text-[var(--facet-text)]'
                }`}
              >
                {review.body}
              </p>

              {review.moderatedRemoved && review.moderatedReason && (
                <p className="text-xs leading-snug text-[var(--facet-text-muted)] [overflow-wrap:anywhere]">
                  Reason: {review.moderatedReason}
                </p>
              )}

              {!review.moderatedRemoved && (
                <div className="flex items-center justify-end gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onReportReview(review.id)}
                    className="app-btn-ghost min-h-9 px-2 text-sm font-medium"
                  >
                    Report
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onModerateReview(review.id)}
                      className="app-btn-ghost min-h-9 px-2 text-sm font-medium text-[var(--app-status-danger-fg)] hover:text-[var(--app-status-danger-fg)]"
                    >
                      Moderate
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
