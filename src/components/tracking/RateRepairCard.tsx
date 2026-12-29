import { useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { submitJobReview } from '../../services/phase9Service';
import type { ShopReview } from '../../types';

interface RateRepairCardProps {
  token: string;
  shopName: string;
  existingReview: ShopReview | null;
  customerDisplayName?: string;
  previewBusinessId?: string;
  previewJobId?: string;
  onReviewSubmitted: (review: ShopReview) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Needs improvement',
  2: 'Below expectations',
  3: 'Satisfactory',
  4: 'Very good',
  5: 'Excellent service',
};

export function RateRepairCard({
  token,
  shopName,
  existingReview,
  customerDisplayName,
  previewBusinessId,
  previewJobId,
  onReviewSubmitted,
}: RateRepairCardProps) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (existingReview) {
    return (
      <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl border border-[#9AC44B]/30 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#9AC44B]" />
            <div>
              <h3 className="text-base font-semibold text-[#E5F1F9]">
                Thank you for your verified review!
              </h3>
              <p className="text-xs text-[#E5F1F9]/65">
                Posted for {shopName} · {existingReview.customerDisplayName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1" aria-label={`${existingReview.rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`h-4 w-4 ${
                  star <= existingReview.rating
                    ? 'fill-[#9AC44B] text-[#9AC44B]'
                    : 'text-[#E5F1F9]/25'
                }`}
              />
            ))}
          </div>
        </div>
        {existingReview.feedback && (
          <p className="mt-3 rounded-xl border border-[#E5F1F9]/10 bg-[#0B1B11]/55 px-3.5 py-2.5 text-sm text-[#E5F1F9]/85">
            “{existingReview.feedback}”
          </p>
        )}
      </section>
    );
  }

  const activeStar = hoverRating ?? rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await submitJobReview({
        token,
        rating,
        feedback,
        customerDisplayName,
        previewBusinessId,
        previewJobId,
      });
      onReviewSubmitted(res.review);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit review right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl border border-[#5FA1CF]/25 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5FA1CF]">
          Verified Customer Feedback
        </span>
        <h3 className="text-lg font-semibold text-[#E5F1F9]">Rate Your Repair</h3>
        <p className="text-sm text-[#E5F1F9]/68">
          How was your repair experience with {shopName}? Your rating helps other customers pick trusted shops.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStar;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} star${star === 1 ? '' : 's'}`}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(null)}
                  onClick={() => setRating(star)}
                  className="rounded-lg p-1 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#5FA1CF]"
                >
                  <Star
                    className={`h-7 w-7 transition ${
                      filled
                        ? 'fill-[#9AC44B] text-[#9AC44B]'
                        : 'text-[#E5F1F9]/25 hover:text-[#E5F1F9]/45'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span className="text-xs font-medium text-[#9AC44B]">
            {RATING_LABELS[activeStar] ?? ''}
          </span>
        </div>

        <div>
          <label htmlFor="review-feedback" className="mb-1.5 block text-xs font-medium text-[#E5F1F9]/75">
            Share a quick note (optional)
          </label>
          <textarea
            id="review-feedback"
            rows={3}
            maxLength={1000}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Comment on photo proof transparency, repair speed, or pricing…"
            className="bg-[#0E2115] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold shadow-[0_0_20px_rgba(154,196,75,0.3)] transition-all cursor-pointer inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {submitting ? 'Submitting…' : 'Submit Verified Review'}
          </button>
        </div>
      </form>
    </section>
  );
}
