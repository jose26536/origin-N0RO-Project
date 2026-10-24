"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import {
  AGENT_PROFESSIONS,
  routeNativeAsk,
  type AgentProfessionId,
} from "@/lib/noro-data/ai/agent-professions";
import type { GlobePhase } from "./AgentGlobe";

const EXAMPLES = [
  "Find B2B SaaS companies in France",
  "Verify stripe.com",
  "Watch signals on fintech in the UK",
  "Companies similar to Notion in Europe",
] as const;

type Props = {
  /** Compact for denser layouts */
  size?: "md" | "lg";
  className?: string;
  autoFocus?: boolean;
  /** Drive the evidence AgentGlobe phase from ask activity. */
  onGlobePhase?: (phase: GlobePhase) => void;
};

export function AiNativeAskBar({ size = "lg", className = "", autoFocus, onGlobePhase }: Props) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [going, setGoing] = useState(false);

  const preview = useMemo(() => routeNativeAsk(value), [value]);
  const activeId: AgentProfessionId = preview.profession;
  const activeProfession = AGENT_PROFESSIONS.find((p) => p.id === activeId);

  useEffect(() => {
    if (!onGlobePhase) return;
    if (going) onGlobePhase("understand");
    else if (value.trim()) onGlobePhase("search");
    else onGlobePhase("idle");
  }, [going, value, onGlobePhase]);

  function go(raw = value) {
    const route = routeNativeAsk(raw);
    setGoing(true);
    onGlobePhase?.("understand");
    router.push(route.href);
  }

  function seedProfession(id: AgentProfessionId) {
    const p = AGENT_PROFESSIONS.find((x) => x.id === id);
    if (!p) return;
    const seed =
      p.id === "verify"
        ? "Verify microsoft.com"
        : p.id === "discover"
          ? "Find B2B SaaS companies in France"
          : p.id === "track"
            ? "Watch signals on fintech in the UK"
            : p.id === "draft" || p.id === "campaign"
              ? "Prospect companies for a cold outreach draft"
              : p.promise;
    setValue(seed);
  }

  return (
    <div className={`noro-ask-bar noro-ask-bar--${size} ${className}`.trim()}>
      <div className="noro-ask-bar__frame">
        <div className="noro-ask-bar__frame-head">
          <span className="noro-ask-bar__kicker">
            <Sparkles size={14} strokeWidth={2.25} aria-hidden />
            AI Native command
          </span>
          <span className="noro-ask-bar__status" data-live={value.trim() ? "true" : undefined}>
            {value.trim() ? activeProfession?.verb : "Store-only · evidence-backed"}
          </span>
        </div>

        <form
          className="noro-ask-bar__shell"
          onSubmit={(e) => {
            e.preventDefault();
            if (!value.trim() || going) return;
            go();
          }}
        >
          <span className="noro-ask-bar__pulse" aria-hidden />
          <label className="sr-only" htmlFor="noro-native-ask">
            Ask AI Native
          </label>
          <input
            id="noro-native-ask"
            type="text"
            value={value}
            autoFocus={autoFocus}
            autoComplete="off"
            spellCheck={false}
            maxLength={400}
            disabled={going}
            placeholder="Ask AI Native — ICP, find companies, verify a domain…"
            onChange={(e) => setValue(e.target.value)}
            onInput={(e) => setValue((e.target as HTMLInputElement).value)}
            className="noro-ask-bar__input"
          />
          <button
            type="submit"
            className="noro-ask-bar__go"
            disabled={going || !value.trim()}
            aria-label={preview.label}
          >
            <span className="noro-ask-bar__go-label">{going ? "Opening…" : preview.label}</span>
            <ArrowRight size={17} strokeWidth={2.35} aria-hidden />
          </button>
        </form>

        <div className="noro-ask-bar__workflow" aria-label="AI Native workflow">
          <div className="noro-ask-bar__workflow-track" aria-hidden />
          <ul className="noro-ask-bar__workflow-steps">
            {AGENT_PROFESSIONS.map((p, index) => {
              const isActive = p.id === activeId && Boolean(value.trim());
              const isPast =
                Boolean(value.trim()) &&
                AGENT_PROFESSIONS.findIndex((x) => x.id === activeId) > index;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className="noro-ask-bar__wf-step"
                    data-active={isActive ? "true" : undefined}
                    data-past={isPast ? "true" : undefined}
                    data-status={p.status}
                    title={`${p.promise} — ${p.boundary}`}
                    onClick={() => seedProfession(p.id)}
                  >
                    <span className="noro-ask-bar__wf-index">{String(index + 1).padStart(2, "0")}</span>
                    <span className="noro-ask-bar__wf-label">{p.label}</span>
                    <span className="noro-ask-bar__wf-verb">{p.verb}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="noro-ask-bar__examples" aria-label="Suggested prompts">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            className="noro-ask-bar__chip"
            onClick={() => go(ex)}
            disabled={going}
          >
            {ex}
          </button>
        ))}
      </div>

      <p className="noro-ask-bar__hint">
        {value.trim()
          ? `${preview.label} · ${activeProfession?.noroDoes}`
          : "Company evidence and qualification — contacts and live cold send stay gated."}
      </p>
    </div>
  );
}
