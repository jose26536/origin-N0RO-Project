"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { routeNativeAsk } from "@/lib/noro-data/ai/agent-professions";

const EXAMPLES = ["Find B2B SaaS companies in France", "Verify stripe.com", "Watch signals on fintech in the UK"] as const;

/** Natural-language entry that routes to the right N0RO product (no answer is generated here). */
export function HeroCommand() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [going, setGoing] = useState(false);
  const preview = useMemo(() => routeNativeAsk(value), [value]);

  function go(raw: string) {
    if (!raw.trim()) return;
    setGoing(true);
    router.push(routeNativeAsk(raw).href);
  }

  return (
    <div className="w-full max-w-[560px]">
      <form
        className="n-search !h-14"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <Sparkles className="h-4 w-4 flex-none text-[var(--brand-violet-hi)]" aria-hidden />
        <label htmlFor="n-hero-ask" className="sr-only">Ask N0RO</label>
        <input
          id="n-hero-ask"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={400}
          autoComplete="off"
          disabled={going}
          placeholder="Find companies, verify a domain, track signals…"
        />
        <button type="submit" className="n-btn n-btn--light n-btn--sm h-10" disabled={going || !value.trim()} aria-label={preview.label}>
          {going ? "Opening…" : value.trim() ? preview.label : "Ask"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" disabled={going} onClick={() => go(ex)} className="n-chip transition-colors hover:border-[var(--line-3)] hover:text-[var(--fg-1)]">
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
