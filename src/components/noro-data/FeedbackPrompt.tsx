"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MessageSquare, X } from "lucide-react";

const DISMISS_KEY = "noro_feedback_dismissed_v1";
/** Rendered by WorkspaceShell in the top bar's right corner, next to Ask AI. */
export const FEEDBACK_SLOT_ID = "n-feedback-slot";

const subscribeNoop = () => () => {};

function wasDismissed(product: string) {
  try {
    return Boolean(sessionStorage.getItem(`${DISMISS_KEY}:${product}`));
  } catch {
    return false;
  }
}

/**
 * Feedback lives behind a small "Feedback" trigger in the workspace top bar. It never
 * opens on its own and never floats over results: the panel opens only when the
 * user asks for it, anchored under the trigger.
 */
export function FeedbackPrompt({
  product,
  ready,
  accountRef,
}: {
  product: string;
  /** Show the trigger only after meaningful usage completed. */
  ready: boolean;
  accountRef?: string | null;
}) {
  // Server snapshot is null, so the trigger never takes part in hydration.
  const slot = useSyncExternalStore(subscribeNoop, () => document.getElementById(FEEDBACK_SLOT_ID), () => null);
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && wasDismissed(product));
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ready || hidden || !slot) return null;

  function hideForSession() {
    try {
      sessionStorage.setItem(`${DISMISS_KEY}:${product}`, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
    setHidden(true);
  }

  async function submit() {
    if (!rating || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/noro-data/launch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "feedback", rating, comment, product, accountRef: accountRef ?? null }),
      });
      if (!response.ok) throw new Error("not_saved");
      hideForSession();
    } catch {
      setError("Feedback could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="relative" onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="n-feedback-panel"
        aria-label="Give feedback"
        className="n-btn n-btn--ghost n-btn--sm !h-10 !w-10 !px-0 sm:!h-8 sm:!w-auto sm:!px-3"
      >
        <MessageSquare className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">Feedback</span>
      </button>
      {open ? (
        <div
          id="n-feedback-panel"
          role="dialog"
          aria-label="Feedback"
          className="n-pop absolute right-0 top-full z-[60] mt-2 w-[min(calc(100vw-2rem),320px)] rounded-[var(--r-lg)] border border-[var(--line-2)] bg-[var(--ink-2)] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.5)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[14px] font-semibold">How useful was N0RO?</p>
              <p className="mt-0.5 text-[12px] text-[var(--fg-3)]">Optional. About your use of {product}.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close feedback" className="-mr-2 -mt-2 grid h-10 w-10 place-items-center rounded-[var(--r-sm)] text-[var(--fg-3)] hover:bg-white/5 hover:text-[var(--fg-1)]">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1" role="radiogroup" aria-label="Rating from 1 to 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} of 5`}
                onClick={() => setRating(n)}
                className={`h-10 rounded-[var(--r-sm)] border text-[13px] font-medium tabular-nums ${
                  rating === n ? "border-[var(--fg-2)] bg-white/[0.08] text-[var(--fg-1)]" : "border-[var(--line-1)] text-[var(--fg-3)] hover:border-[var(--line-3)] hover:text-[var(--fg-1)]"
                }`}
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
              {error ? <p role="alert" className="mt-2 text-[12px] text-[var(--warn-fg,#F5B942)]">{error}</p> : null}
              <button type="button" disabled={busy} onClick={() => void submit()} className="n-btn n-btn--primary n-btn--sm mt-3 w-full">
                {busy ? "Sending…" : "Send feedback"}
              </button>
            </>
          ) : null}
          <button type="button" onClick={hideForSession} className="mt-3 text-[12px] text-[var(--fg-3)] hover:text-[var(--fg-1)]">
            Don’t ask again this session
          </button>
        </div>
      ) : null}
    </div>,
    slot,
  );
}
