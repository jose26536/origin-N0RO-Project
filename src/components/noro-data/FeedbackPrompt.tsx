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
    <div className="fixed bottom-4 right-4 z-[55] w-[min(100vw-2rem,360px)] rounded-2xl border border-[rgba(124,92,255,0.28)] bg-[#0A0E1F]/96 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl">
      <p className="text-[14px] font-semibold text-[#F8F9FB]">How useful was NORO?</p>
      <p className="mt-1 text-[12px] text-[#A8AABC]">
        Real feedback only — optional, after you used {product}.
      </p>
      <div className="mt-3 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            className={`rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors ${
              rating === n
                ? "border-[rgba(124,92,255,0.6)] bg-[rgba(124,92,255,0.2)] text-white"
                : "border-[rgba(124,92,255,0.16)] text-[#A8AABC] hover:text-white"
            }`}
            aria-label={`${n} star`}
          >
            {n} ★
          </button>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="sr-only">What should we improve?</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
          placeholder="What should we improve? (optional)"
          className="mt-1 w-full resize-none rounded-xl border border-[rgba(124,92,255,0.18)] bg-[rgba(5,6,9,0.8)] px-3 py-2 text-[13px] text-white outline-none placeholder:text-[#6E7281] focus:border-[#7C5CFF]"
        />
      </label>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={!rating || busy}
          onClick={() => void submit()}
          className="noro-btn noro-btn-primary !min-h-10 flex-1 text-[13px]"
        >
          Submit
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="noro-btn noro-btn-ghost !min-h-10 text-[13px]"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
