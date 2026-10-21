"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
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

  return (
    <div className={`noro-ask-bar noro-ask-bar--${size} ${className}`.trim()}>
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
          <span>{going ? "Opening…" : preview.label}</span>
          <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      </form>

      <ul className="noro-ask-bar__roles" aria-label="AI Native professions">
        {AGENT_PROFESSIONS.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="noro-ask-bar__role"
              data-active={p.id === activeId && value.trim() ? "true" : undefined}
              data-status={p.status}
              title={`${p.promise} — ${p.boundary}`}
              onClick={() => {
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
              }}
            >
              <span className="noro-ask-bar__role-label">{p.label}</span>
              <span className="noro-ask-bar__role-verb">{p.verb}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="noro-ask-bar__examples">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            className="noro-ask-bar__example"
            onClick={() => go(ex)}
            disabled={going}
          >
            {ex}
          </button>
        ))}
      </div>

      <p className="noro-ask-bar__hint">
        {value.trim()
          ? `${preview.label} · ${AGENT_PROFESSIONS.find((p) => p.id === activeId)?.noroDoes}`
          : "Company evidence & qualification — contacts and live cold send stay gated."}
      </p>
    </div>
  );
}
