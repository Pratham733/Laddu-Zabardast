import Box from "@mui/material/Box";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button-new";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks";
import { errorMessage } from "@/lib/store-display";
import type { Review } from "@/models";
import { getProductReviews, submitReview, updateReview } from "@/routes/reviews";

const ratings = [1, 2, 3, 4, 5];
const emptyReview = { rating: 0, comment: "" };
const reviewAction = "min-h-11 rounded-xl px-4 font-semibold shadow-none";
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });

function validRating(rating: number) {
  return ratings.includes(rating);
}

function Stars({ rating }: { rating: number }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 text-orange-700 dark:text-orange-400">
      {ratings.map(star => <span key={star}>{star <= rating ? "★" : "☆"}</span>)}
    </span>
  );
}

export function useProductReviews(productId?: string) {
  const [items, setItems] = useState<Review[]>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    getProductReviews(productId)
      .then(({ reviews }) => { if (active) setItems(reviews ?? []); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [productId, attempt]);

  function reload() {
    setLoadError(false);
    setAttempt(current => current + 1);
  }

  function recordSave(review: Review) {
    setItems(current => {
      const reviews = current ?? [];
      if (reviews.some(item => item.id === review.id)) {
        return reviews.map(item => item.id === review.id ? review : item);
      }
      // A new review goes first among unpinned reviews, as it does on reload.
      return [...reviews.filter(item => item.pinned), review, ...reviews.filter(item => !item.pinned)];
    });
  }

  return { items, loadError, reload, recordSave };
}

export function ReviewSummary({ reviews }: { reviews: Review[] | undefined }) {
  const scores = reviews?.map(review => review.rating).filter(validRating) ?? [];
  const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : undefined;
  const count = reviews?.length;
  return (
    <a href="#product-reviews" className="mb-4 mt-1 inline-flex min-h-11 w-fit max-w-full flex-wrap items-center gap-x-2 rounded-md text-sm font-medium underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
      {average !== undefined && <><Stars rating={Math.round(average)} /><span>{average.toFixed(1)} out of 5</span></>}
      <span className="underline">{count === undefined ? "Customer reviews" : count === 0 ? "No reviews yet" : `${count} ${count === 1 ? "review" : "reviews"}`}</span>
    </a>
  );
}

export function ProductReviews({ productId, reviews }: {
  productId: string;
  reviews: ReturnType<typeof useProductReviews>;
}) {
  const { user, isUserAdmin } = useAuth();
  const { items, loadError, reload, recordSave } = reviews;
  const [editor, setEditor] = useState<{ review?: Review }>();
  const [form, setForm] = useState(emptyReview);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [status, setStatus] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editorRef = useRef<HTMLHeadingElement>(null);
  const ratingRef = useRef<HTMLButtonElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const saveInProgress = useRef(false);

  const ownReview = items?.find(review => review.userId === user?.userId);
  const ratingError = submitted && !validRating(form.rating);
  const commentError = submitted && !form.comment.trim();

  useEffect(() => {
    if (editor) {
      editorRef.current?.focus({ preventScroll: true });
      editorRef.current?.scrollIntoView({ block: "start" });
    }
  }, [editor]);

  function openEditor(review?: Review) {
    setEditor({ review });
    setForm(review ? { rating: review.rating, comment: review.comment } : emptyReview);
    setSubmitted(false);
    setSaveError("");
    setStatus("");
  }

  function closeEditor() {
    setEditor(undefined);
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "start" });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user || !editor || saveInProgress.current) return;
    setSubmitted(true);
    const comment = form.comment.trim();
    const invalidField = !validRating(form.rating) ? ratingRef.current : !comment ? commentRef.current : null;
    if (invalidField) {
      invalidField.focus({ preventScroll: true });
      invalidField.scrollIntoView({ block: "center" });
      return;
    }

    saveInProgress.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const payload = { rating: form.rating, comment };
      const editingId = editor.review?.id;
      const { review } = editingId
        ? await updateReview(productId, editingId, payload)
        : await submitReview(productId, payload);
      recordSave(review);
      setStatus(editingId ? "Review updated." : "Review posted.");
      closeEditor();
    } catch (reason) {
      setSaveError(errorMessage(reason, "Could not save your review. Please try again."));
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="mt-10 border-t pt-6" aria-labelledby="product-reviews">
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
        <h2 id="product-reviews" ref={headingRef} tabIndex={-1} className="scroll-mt-24 text-2xl font-semibold">Customer reviews</h2>
        {user && items && !editor && !ownReview && (
          <Button type="button" variant="outline" className={reviewAction} onClick={() => openEditor()}>Write a review</Button>
        )}
      </Box>
      <p role="status" className={status ? "mt-2 text-sm font-medium" : "sr-only"}>{status}</p>
      {loadError ? (
        <Box sx={{
          marginTop: "0.75rem",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "0.5rem",
            marginBottom: "0px",
          },
        }}>
          <p role="alert" className="text-sm text-destructive">Could not load reviews.</p>
          <Button type="button" variant="outline" className={reviewAction} onClick={reload}>Retry reviews</Button>
        </Box>
      ) : !items ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">Loading reviews…</p>
      ) : items.length === 0 && !editor && (
        <p className="mt-3 text-sm text-muted-foreground">No reviews yet. Be the first to share your experience.</p>
      )}

      {editor && (
        <form onSubmit={handleSubmit} className="mt-4 rounded-xl border bg-card p-4" noValidate>
          <h3 ref={editorRef} tabIndex={-1} className="mb-3 scroll-mt-24 font-semibold">{editor.review ? "Edit review" : "Write a review"}</h3>
          <fieldset disabled={saving} className="space-y-3">
            <Box role="group" aria-label="Rating" aria-invalid={ratingError} aria-describedby={ratingError ? "review-rating-error" : undefined}>
              <span className="mb-1 block text-sm font-medium">Rating</span>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: "0.375rem" }}>
                {ratings.map(rating => (
                  <Button
                    key={rating}
                    ref={rating === 1 ? ratingRef : undefined}
                    type="button"
                    variant="outline"
                    size="icon"
                    className={`h-11 w-11 rounded-xl text-lg shadow-none aria-[invalid=true]:border-destructive aria-[invalid=true]:transition-none aria-[invalid=true]:focus-visible:ring-destructive ${rating <= form.rating ? "border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-400" : "text-muted-foreground"}`}
                    aria-label={`Rate ${rating} ${rating === 1 ? "star" : "stars"}`}
                    aria-pressed={rating === form.rating}
                    aria-invalid={ratingError}
                    aria-describedby={ratingError ? "review-rating-error" : undefined}
                    onClick={() => setForm(current => ({ ...current, rating }))}
                  >
                    {rating <= form.rating ? "★" : "☆"}
                  </Button>
                ))}
              </Box>
              {ratingError && <p id="review-rating-error" className="mt-1 text-sm text-destructive">Choose a star rating.</p>}
            </Box>
            <Box>
              <label htmlFor="review-comment" className="mb-1 block text-sm font-medium">Your review</label>
              <Textarea id="review-comment" ref={commentRef} className="min-h-24 rounded-xl" value={form.comment}
                required aria-invalid={commentError} aria-describedby={commentError ? "review-comment-error" : undefined}
                onChange={event => setForm(current => ({ ...current, comment: event.target.value }))} />
              {commentError && <p id="review-comment-error" className="mt-1 text-sm text-destructive">Write a few words about your experience.</p>}
            </Box>
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              <Button type="submit" className={`${reviewAction} bg-orange-700 text-white hover:bg-orange-800`}>
                {saving ? "Saving…" : editor.review ? "Save changes" : "Post review"}
              </Button>
              <Button type="button" variant="outline" className={reviewAction} onClick={closeEditor}>Cancel</Button>
            </Box>
          </fieldset>
        </form>
      )}

      {!!items?.length && (
        <ul className="mt-4 divide-y rounded-xl border bg-card px-4">
          {items.map(review => {
            const own = review.userId === user?.userId;
            const date = new Date(review.createdAt);
            const author = review.userName?.trim() || "Customer";
            return (
              <li key={review.id} className="py-4">
                <Box sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  columnGap: "1rem",
                  rowGap: "0.5rem",
                }}>
                  <Box sx={{ minWidth: "0px" }}>
                    <p className="break-words font-semibold">{author}{own && <> <span className="ml-1 text-xs font-normal text-muted-foreground">Your review</span></>}</p>
                    {validRating(review.rating) && (
                      <Box sx={{
                        marginTop: "0.25rem",
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        columnGap: "0.5rem",
                        fontSize: "0.875rem",
                        lineHeight: "1.25rem",
                      }}>
                        <Stars rating={review.rating} /><span>{review.rating} out of 5</span>
                      </Box>
                    )}
                    {!Number.isNaN(date.getTime()) && <time dateTime={review.createdAt} className="text-xs text-muted-foreground">{dateFormat.format(date)}</time>}
                  </Box>
                  {review.id && (own || isUserAdmin()) && !editor && (
                    <Button type="button" variant="outline" className={reviewAction}
                      aria-label={own ? undefined : `Edit review by ${author}`} onClick={() => openEditor(review)}>
                      {own ? "Edit your review" : "Edit review"}
                    </Button>
                  )}
                </Box>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm">{review.comment}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
