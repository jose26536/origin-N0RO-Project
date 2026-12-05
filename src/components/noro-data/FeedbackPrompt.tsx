"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "noro_feedback_dismissed_v1";

export function FeedbackPrompt({
  product,
  ready,
  accountRef,
}: {
  product: string;
  /** Show only after meaningful usage completed. */
  ready: boolean;
  accountRef?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready || sent) return;
    try {
      if (sessionStorage.getItem(`${DISMISS_KEY}:${product}`)) return;
    } catch {
      /* ignore */
    }
    const t = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, [ready, product, sent]);

  if (!open || sent) return null;

  async function submit() {
    if (!rating || busy) return;
    setBusy(true);
    try {
      await fetch("/api/noro-data/launch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "feedback",
          rating,
          comment,
          product,
          accountRef: accountRef ?? null,
        }),
      });
      setSent(true);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    try {
      sessionStorage.setItem(`${DISMISS_KEY}:${product}`, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  return (
    <div role="dialog" aria-label="Feedback" className="n-rise fixed bottom-4 right-4 z-[55] w-[min(100vw-2rem,340px)] rounded-2xl border border-[var(--line-2)] bg-[var(--ink-2)]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.6)] backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13.5px] font-semibold">How useful was N0RO?</p>
          <p className="mt-0.5 text-[12px] text-[var(--fg-3)]">Optional · after you used {product}.</p>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss feedback" className="grid h-6 w-6 place-items-center rounded-md text-[var(--fg-3)] hover:bg-white/5 hover:text-[var(--fg-1)]">×</button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            onClick={() => setRating(n)}
            className={`h-9 rounded-lg border text-[12.5px] font-medium transition-colors ${
              rating === n ? "border-[#7C5CFF]/60 bg-[#7C5CFF]/20 text-[var(--fg-1)]" : "border-[var(--line-1)] text-[var(--fg-3)] hover:border-[var(--line-3)] hover:text-[var(--fg-1)]"
            }`}
            aria-label={`${n} star`}
          >
            {n}
          </button>
        ))}
      </div>
      {rating ? (
        <>
          <label className="mt-3 block">
            <span className="sr-only">What should we improve?</span>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="What should we improve? (optional)" className="n-textarea resize-none text-[13px]" />
          </label>
          <button type="button" disabled={busy} onClick={() => void submit()} className="n-btn n-btn--primary n-btn--sm mt-3 w-full">
            Send feedback
          </button>
        </>
      ) : null}
    </div>
  );
}
