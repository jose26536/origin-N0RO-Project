"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquareText, X } from "lucide-react";
import {
  DOCS_PRODUCT,
  PRODUCT_ROUTE_MAP,
  VERIFY_PRODUCT,
} from "@/lib/noro-data/architecture";
import { NORO_SUBSCRIPTIONS, NORO_TRIAL, trialThenPriceLine } from "@/lib/noro-data/commercial-catalog";
import { useNoroSessionOptional } from "./session";

type AskAiContextValue = {
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
};

const AskAiContext = createContext<AskAiContextValue | null>(null);

export function useAskAi() {
  const ctx = useContext(AskAiContext);
  return ctx;
}

export function AskAiProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const value = useMemo(() => ({ open, setOpen, toggle }), [open, toggle]);

  return (
    <AskAiContext.Provider value={value}>
      {children}
      <AskAiPanel />
    </AskAiContext.Provider>
  );
}

type Message = { role: "user" | "assistant"; text: string };

function contextFromPath(pathname: string) {
  if (pathname.startsWith("/verify")) {
    return {
      id: "verify" as const,
      title: VERIFY_PRODUCT.title,
      accent: VERIFY_PRODUCT.accent,
      prompts: [
        "What can I do here?",
        "How does Verify → AI work?",
        "What sources does Verify use?",
        "Explain my current usage",
      ],
    };
  }
  if (pathname.startsWith("/commerce")) {
    return {
      id: "commerce" as const,
      title: "N0RO Commerce",
      accent: "#7C5CFF",
      prompts: [
        "What can I do here?",
        "How does Commerce AI work?",
        "What do signals prove?",
        "Explain my current usage",
      ],
    };
  }
  if (pathname.startsWith("/data/missions")) {
    return {
      id: "missions" as const,
      title: "Mission Control",
      accent: "#7C5CFF",
      prompts: [
        "What can I do here?",
        "What requires owner approval?",
        "How do missions stay evidence-backed?",
        "Explain my current usage",
      ],
    };
  }
  if (pathname.startsWith("/data/leads")) {
    return {
      id: "leads" as const,
      title: PRODUCT_ROUTE_MAP.leads.title,
      accent: PRODUCT_ROUTE_MAP.leads.accent,
      prompts: [
        "What can I do here?",
        "How are leads qualified?",
        "How do I start a discovery search?",
        "How do I use AI on leads?",
      ],
    };
  }
  if (pathname.startsWith("/data/intelligence")) {
    return {
      id: "intelligence" as const,
      title: PRODUCT_ROUTE_MAP.intelligence.title,
      accent: PRODUCT_ROUTE_MAP.intelligence.accent,
      prompts: [
        "What can I do here?",
        "How does grounded AI analysis work?",
        "How do watchlists work?",
        "Explain my current usage",
      ],
    };
  }
  if (pathname.startsWith("/data/docs") || pathname.startsWith("/data/api") || pathname.startsWith("/data/playground")) {
    const docs = pathname.startsWith("/data/docs");
    return {
      id: docs ? ("docs" as const) : ("api" as const),
      title: docs ? DOCS_PRODUCT.title : PRODUCT_ROUTE_MAP.api.title,
      accent: docs ? DOCS_PRODUCT.accent : PRODUCT_ROUTE_MAP.api.accent,
      prompts: [
        "What can I do here?",
        "How do I use the API?",
        "Where do I find my API key?",
        "How does AI analysis attach to API asks?",
      ],
    };
  }
  if (pathname.startsWith("/data")) {
    return {
      id: "workspace" as const,
      title: "N0RO workspace",
      accent: "#7C5CFF",
      prompts: [
        "What can I do here?",
        "What should I do next in N0RO?",
        "How does Verify work?",
        "Show me how Intelligence works",
      ],
    };
  }
  return {
    id: "home" as const,
    title: "N0RO",
    accent: "#7C5CFF",
    prompts: [
      "What can I do here?",
      "What should I do next in N0RO?",
      "How does Verify work?",
      "How do I use the API?",
      "Show me how Intelligence works",
    ],
  };
}

function answerFor(question: string, pathname: string, creditBalance: number | null): string {
  const q = question.toLowerCase();
  const ctx = contextFromPath(pathname);

  if (/usage|quota|credits|billing|plan|price|trial/.test(q)) {
    const lines = NORO_SUBSCRIPTIONS.map(
      (p) => `${p.name}: $${p.monthlyUsd}/month · ${NORO_TRIAL.disclosure}`,
    );
    const credits =
      creditBalance == null
        ? "Sign in to see your account credits and plan state."
        : creditBalance === 0
          ? "Credits remaining: 0. No prepaid usage balance on this account."
          : `Credits remaining: ${creditBalance.toLocaleString()} (from your account).`;
    return [
      "Billing truth from the live N0RO catalog:",
      ...lines,
      "",
      `Trial: ${NORO_TRIAL.days} days · $${NORO_TRIAL.amountTodayUsd} today · card required · then monthly unless canceled.`,
      credits,
      "I only report real account fields — I will not invent MRR, fake invoices, or placeholder usage.",
    ].join("\n");
  }

  if (/ai-?native|grounded ai|ai analysis|commerce ai|verify\s*→?\s*ai|orchestration|operating brief|readiness/.test(q)) {
    return [
      "N0RO AI-native means intelligence inside real product work — not a chatbot bolted on:",
      "• Product readiness — what matters now, what N0RO knows, and the best next action on each workspace",
      "• Mission Control — owner-approved plans; no silent external actions",
      "• Grounded analysis — optional AI that cites only returned facts, labels itself, and fails closed",
      "",
      "AI analysis is optional, labelled, and metered as Intelligence asks. It never invents rows.",
      "If evidence is missing, N0RO says so. Caps apply per account and globally when AI is enabled.",
    ].join("\n");
  }

  if (/verify/.test(q)) {
    return [
      "N0RO Verify confirms company legal identity against official registries.",
      "You enter a company name; N0RO returns a verified profile with source and confidence on every field.",
      "Primary sources in product today include GLEIF and SEC EDGAR when a match exists.",
      "Verify → AI re-reads the registry profile server-side and charges an Intelligence ask only when AI is produced.",
      `Plan: $${subscriptionLine("verify")}.`,
      "Empty or conflicting evidence stays empty or flagged — Verify does not invent identity.",
    ].join("\n");
  }

  if (/commerce|signal/.test(q) && !/watchlist/.test(q)) {
    return [
      "N0RO Commerce surfaces verified storefront changes from stored observations.",
      "Deterministic explanations always stay; AI analysis is optional behind x-noro-ai-analysis and uses Intelligence asks.",
      "First observations establish a baseline — they do not prove launches, revenue, or buying intent.",
      "Open /commerce/signals — start from verified observations, then optionally add grounded AI.",
    ].join("\n");
  }

  if (/mission|orchestr/.test(q)) {
    return [
      "Mission Control orchestrates outcome contracts with owner approval.",
      "Requires a Leads plan. Agents propose; owners decide. No external actions or model calls without approval.",
      "Open /data/missions when Missions are enabled in this environment.",
    ].join("\n");
  }

  if (/api|endpoint|key|docs/.test(q)) {
    return [
      "N0RO API is the developer intelligence surface.",
      "Use your workspace to create a key, open the playground, and call documented endpoints.",
      "Responses carry provenance — sources stay attached to the data. Grounded AI attaches when enabled.",
      `Plan: $${subscriptionLine("api")}.`,
      "Open Docs from the workspace for authentication, endpoints, and examples.",
    ].join("\n");
  }

  if (/lead|prospect|qualif|outreach|spam/.test(q)) {
    return [
      "N0RO Leads finds qualified B2B prospects with evidence — not spam lists.",
      "Discovery → enrich → verify → list → outreach only when the match is defensible.",
      "Each match should explain why it qualified. Optional Intelligence AI is available for grounded analysis.",
      `Plan: $${subscriptionLine("leads")}.`,
    ].join("\n");
  }

  if (/intel|research|watchlist|graph/.test(q)) {
    return [
      "N0RO Intelligence is the AI research command over the company graph.",
      "Ask grounded questions; answers cite stored evidence. Empty stays empty.",
      "Optional grounded AI analysis labels itself and cites only returned facts.",
      "Use watchlists, signals, changes, and trends for ongoing research.",
      `Plan: $${subscriptionLine("intelligence")}.`,
    ].join("\n");
  }

  if (/what can i do|here\?|onboarding|start|help/.test(q)) {
    return [
      `You are on ${ctx.title}.`,
      "Across N0RO you can:",
      "• Verify — confirm company identity with evidence (+ optional AI)",
      "• API — call production endpoints with provenance",
      "• Intelligence — ask the graph with grounded answers",
      "• Leads — qualify B2B prospects before outreach",
      "• Commerce — evidence-backed storefront signals (+ optional AI)",
      "• Mission Control — owner-approved agent orchestration",
      "• Docs — authentication, endpoints, and quick start",
      "",
      "Use the operating brief on each product surface for what matters now and the best next action.",
    ].join("\n");
  }

  return [
    "I can help with N0RO products, operating briefs, onboarding, usage, and how to perform common tasks.",
    "I will not invent customers, metrics, billing numbers, or capabilities that are not in the product.",
    "",
    "Try a suggested prompt, or ask about AI-native readiness, Verify, API, Intelligence, Leads, Commerce, Missions, Docs, trial, or usage.",
  ].join("\n");
}

function subscriptionLine(id: "verify" | "api" | "intelligence" | "leads") {
  const p = NORO_SUBSCRIPTIONS.find((x) => x.id === id)!;
  return `${p.monthlyUsd}/month · ${trialThenPriceLine(p.monthlyUsd)}`;
}

function AskAiPanel() {
  const ctx = useAskAi();
  const pathname = usePathname() ?? "/";
  const session = useNoroSessionOptional();
  const page = contextFromPath(pathname);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ctx?.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") ctx.setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctx]);

  // Reset the conversation when the route changes (render-time adjustment, not an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMessages([]);
    setInput("");
  }

  if (!ctx) return null;

  async function submit(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text: q }]);
    setInput("");
    // Prefer grounded console ask when signed in on a product surface.
    let reply: string | null = null;
    const product =
      page.id === "api" || page.id === "leads" || page.id === "intelligence" ? page.id : null;
    if (session?.snap && product && /compan|find |search|match|who |which /.test(q.toLowerCase())) {
      try {
        const json = (await session.post({
          action: "ask",
          q,
          product,
          refine: false,
        })) as { summary?: string; ok?: boolean } | null;
        if (json?.summary) reply = json.summary;
      } catch {
        reply = null;
      }
    }
    if (!reply) {
      reply = answerFor(q, pathname, session?.snap?.account.creditBalance ?? null);
    }
    setMessages((m) => [...m, { role: "assistant", text: reply! }]);
    setBusy(false);
  }

  return (
    <>
      <div
        className={`fixed inset-0 z-[60] bg-black/50 transition-opacity duration-300 ${
          ctx.open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!ctx.open}
        onClick={() => ctx.setOpen(false)}
      />
      <aside
        className={`fixed inset-y-0 right-0 z-[70] flex w-full max-w-[420px] flex-col border-l border-[var(--line-2)] bg-[var(--ink-2)] shadow-[-20px_0_60px_rgba(0,0,0,0.55)] transition-transform duration-200 ease-out ${
          ctx.open ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="N0RO Ask AI"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-1)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-[var(--fg-2)]" aria-hidden />
              <p className="text-[16px] font-semibold tracking-tight text-[var(--fg-1)]">
                Ask AI
              </p>
            </div>
            <p className="mt-1 truncate text-[12px] text-[var(--fg-2)]" style={{ color: page.accent }}>
              {page.title}
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-[rgba(124,92,255,0.2)] p-2 text-[var(--fg-2)] hover:text-white"
            aria-label="Close Ask AI"
            onClick={() => ctx.setOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.length === 0 ? (
            <div className="noro-glass rounded-xl p-4">
              <p className="text-[13px] leading-relaxed text-[var(--fg-2)]">
                Ask about this page, products, onboarding, or usage. Answers stay grounded in
                real N0RO capabilities — no invented metrics.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {page.prompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="rounded-full border border-[rgba(124,92,255,0.28)] bg-[rgba(124,92,255,0.08)] px-3 py-1.5 text-[12px] text-[var(--fg-2)] transition-colors hover:border-[rgba(124,92,255,0.55)] hover:text-white"
                    onClick={() => void submit(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={`${m.role}-${i}`}
                className={`rounded-xl px-4 py-3 text-[13px] leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-8 bg-[rgba(124,92,255,0.18)] text-[var(--fg-1)]"
                    : "mr-4 border border-[rgba(124,92,255,0.14)] bg-[rgba(26,29,46,0.75)] text-[var(--fg-2)]"
                }`}
              >
                {m.text}
              </div>
            ))
          )}
          {busy ? (
            <p className="text-[12px] text-[var(--fg-3)]">Thinking with N0RO context…</p>
          ) : null}
        </div>

        <form
          className="border-t border-[rgba(124,92,255,0.14)] p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(input);
          }}
        >
          <label className="sr-only" htmlFor="noro-ask-ai-input">
            Ask me anything
          </label>
          <div className="flex items-end gap-2 rounded-xl border border-[var(--line-2)] bg-[var(--ink-1)] p-2">
            <textarea
              id="noro-ask-ai-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything..."
              className="max-h-32 min-h-[48px] flex-1 resize-none bg-transparent px-2 py-2 text-[14px] text-white outline-none placeholder:text-[var(--fg-3)]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="noro-btn noro-btn-primary !min-h-10 shrink-0 px-4 text-[13px]"
            >
              Ask
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

/** Compact header control. Icon-only on phones (40px target), labelled from sm up. */
export function AskAiTrigger({ className = "" }: { className?: string }) {
  const ctx = useAskAi();
  if (!ctx) return null;
  return (
    <button
      type="button"
      onClick={ctx.toggle}
      className={`n-btn n-btn--secondary n-btn--sm !w-10 !px-0 sm:!w-auto sm:!px-3 ${className}`}
      aria-expanded={ctx.open}
      aria-haspopup="dialog"
      aria-label="Ask AI"
    >
      <MessageSquareText className="h-4 w-4" aria-hidden />
      <span className="hidden sm:inline">Ask AI</span>
    </button>
  );
}
