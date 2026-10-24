/**
 * N0RO product operating briefs — first-party activation and situational guidance.
 * Modes: activation (product readiness), orchestration (Mission Control), evidence (Verify/Commerce AI).
 */
import type { NoroProductId } from "../types";
import type { AiNativeRuntimeStatus } from "./runtime-status";

export type BriefMode = "activation" | "orchestration" | "evidence";

export type BriefFact = {
  label: string;
  value: string;
  tone: "ok" | "warn" | "muted";
};

export type BriefAttention = {
  id: string;
  title: string;
  detail: string;
};

export type ProductOperatingBrief = {
  product: NoroProductId | "verify" | "commerce" | "missions";
  mode: BriefMode;
  /** Short product-facing title — never third-party names. */
  title: string;
  /** One-line promise grounded in what N0RO actually does. */
  promise: string;
  /** What matters right now. */
  situation: string;
  known: BriefFact[];
  attention: BriefAttention[];
  next: { href: string; label: string; why: string };
  authority: {
    canRun: string[];
    needsApproval: string[];
    alreadyDone: string[];
  };
  readiness: {
    signedIn: boolean;
    planActive: boolean;
    evidenceReady: boolean;
    aiReady: boolean;
    complete: boolean;
  };
};

type UsageLike = { used: number; limit: number; remaining: number; period: string };
type SnapLike = {
  account?: { id?: string } | null;
  launchUsage?: Partial<Record<NoroProductId, UsageLike>>;
  keys?: Array<{ revokedAt: string | null }>;
  usage?: Array<{ endpoint: string; status: string }>;
  aiNative?: AiNativeRuntimeStatus;
};

/** @deprecated Use productOperatingBrief — kept for call-site migration. */
export type ProductAiWorkflow = ProductOperatingBrief & {
  pillar: BriefMode;
  steps: Array<{ id: string; title: string; detail: string; href?: string; done: boolean }>;
  nextHref: string;
  nextLabel: string;
  complete: boolean;
};

export function productOperatingBrief(
  product: NoroProductId | "verify" | "commerce" | "missions",
  snap: SnapLike | null | undefined,
): ProductOperatingBrief {
  const signedIn = Boolean(snap?.account?.id);
  const intel = snap?.launchUsage?.intelligence;
  const leads = snap?.launchUsage?.leads;
  const productUsage =
    product === "verify" || product === "commerce"
      ? intel
      : product === "missions"
        ? leads
        : snap?.launchUsage?.[product === "api" || product === "leads" || product === "intelligence" ? product : "intelligence"];
  const planActive = Boolean(productUsage && productUsage.limit > 0);
  const evidenceReady = Boolean(snap?.usage?.some(u => u.status === "ok" && (u.endpoint === "ASK_RUNS" || u.endpoint === "API_RUNS" || u.endpoint === "LEADS_RUNS")));
  const aiDone = Boolean(snap?.usage?.some(u => u.status === "ok" && u.endpoint === "AI_ANALYSIS"));
  const hasKey = Boolean(snap?.keys?.some(k => !k.revokedAt));
  const analysisReady = Boolean(snap?.aiNative?.analysisEnabled);
  const remaining = productUsage?.remaining ?? 0;
  const period = productUsage?.period ?? "none";

  const knownBase = (extra: BriefFact[]): BriefFact[] => [
    { label: "Session", value: signedIn ? "Signed in" : "Guest", tone: signedIn ? "ok" : "warn" },
    { label: "Allowance", value: planActive ? `${remaining} remaining · ${period}` : "Not activated", tone: planActive ? "ok" : "warn" },
    { label: "Grounded AI", value: analysisReady ? `Ready · ${snap?.aiNative?.model ?? "model"}` : "Not enabled in this environment", tone: analysisReady ? "ok" : "muted" },
    ...extra,
  ];

  if (product === "missions") {
    const attention: BriefAttention[] = [];
    if (!signedIn) attention.push({ id: "auth", title: "Sign in required", detail: "Mission state is account-scoped and audited." });
    if (signedIn && !planActive) attention.push({ id: "plan", title: "Leads plan required", detail: "Orchestration stays off until a Leads trial or subscription is active." });
    if (signedIn && planActive && !evidenceReady) attention.push({ id: "plan_approve", title: "No approved mission yet", detail: "Create an outcome contract; nothing executes until you approve the plan." });
    const next = !signedIn
      ? { href: "/auth?next=/data/missions", label: "Sign in", why: "Missions cannot start without an owned account." }
      : !planActive
        ? { href: "/data/billing?product=leads#leads", label: "Start Leads trial", why: "Mission Control requires Leads entitlement." }
        : { href: "/data/missions", label: "Open Mission Control", why: "Approve plans before any step with external consequences." };
    return {
      product, mode: "orchestration",
      title: "Mission Control",
      promise: "Outcome contracts, owner approval, evidence-backed steps — no silent external actions.",
      situation: !signedIn ? "You are viewing Mission Control as a guest." : !planActive ? "Your account can enter Mission Control after Leads is activated." : evidenceReady ? "Recent activity recorded. Review open decisions before advancing." : "Ready to define an outcome. Agents propose; you decide.",
      known: knownBase([{ label: "Evidence asks", value: evidenceReady ? "Recorded" : "None yet", tone: evidenceReady ? "ok" : "muted" }]),
      attention,
      next,
      authority: {
        canRun: ["Read stored mission ledger", "Draft outcome contracts from local evidence"],
        needsApproval: ["Any plan execution", "External tool calls", "Saves that mutate Leads lists"],
        alreadyDone: aiDone ? ["Prior AI analysis elsewhere on this account"] : [],
      },
      readiness: { signedIn, planActive, evidenceReady, aiReady: analysisReady, complete: signedIn && planActive && evidenceReady },
    };
  }

  if (product === "verify") {
    const attention: BriefAttention[] = [];
    if (!signedIn) attention.push({ id: "auth", title: "Sign in for AI analysis", detail: "Registry verification works; grounded AI uses Intelligence asks." });
    if (signedIn && !planActive) attention.push({ id: "plan", title: "Intelligence allowance needed for AI", detail: "Verify fields stay registry facts. AI is a separate metered step." });
    if (signedIn && planActive && !aiDone) attention.push({ id: "analyze", title: "No verified company analyzed yet", detail: "Run Verify, then request AI only when you want labelled analysis." });
    const next = !signedIn
      ? { href: "/auth?next=/verify", label: "Sign in", why: "AI analysis meters against your Intelligence allowance." }
      : !planActive
        ? { href: "/data/billing?product=intelligence#intelligence", label: "Activate Intelligence", why: "AI analysis is billed as an Intelligence ask." }
        : { href: "/verify", label: "Verify a company", why: "Registry facts first; AI only when you request it." };
    return {
      product, mode: "evidence",
      title: "Verify → grounded AI",
      promise: "Official registry facts first. Optional AI cites only those facts and labels itself.",
      situation: !signedIn ? "Verify identity now; sign in when you want grounded AI on a profile." : !planActive ? "Registry checks available; AI waits on Intelligence allowance." : aiDone ? "You have run grounded AI on verified evidence." : "Ready to verify, then optionally analyze with citations.",
      known: knownBase([{ label: "AI on Verify", value: aiDone ? "Used this period" : "Not used yet", tone: aiDone ? "ok" : "muted" }]),
      attention,
      next,
      authority: {
        canRun: ["Registry lookup", "Show field-level provenance"],
        needsApproval: ["AI analysis (Intelligence ask)", "Paid Verify plan changes"],
        alreadyDone: aiDone ? ["Grounded AI produced for a verified profile"] : [],
      },
      readiness: { signedIn, planActive, evidenceReady: aiDone, aiReady: analysisReady, complete: signedIn && planActive && aiDone },
    };
  }

  if (product === "commerce") {
    const attention: BriefAttention[] = [];
    if (!signedIn) attention.push({ id: "auth", title: "Sign in", detail: "Commerce AI uses Intelligence asks and never invents launches or revenue." });
    if (signedIn && !planActive) attention.push({ id: "plan", title: "Intelligence allowance", detail: "Deterministic explanations stay free of AI spend; AI requires an ask." });
    if (signedIn && planActive && !aiDone) attention.push({ id: "signal_ai", title: "Optional AI unused", detail: "Open a signal, explain from stored facts, then add AI only if useful." });
    const next = !signedIn
      ? { href: "/auth?next=/commerce/signals", label: "Sign in", why: "AI analysis is account-metered." }
      : !planActive
        ? { href: "/data/billing?product=intelligence#intelligence", label: "Activate Intelligence", why: "Header-gated AI cannot spend asks without allowance." }
        : { href: "/commerce/signals", label: "Open signals", why: "Start from verified observations, not model guesses." };
    return {
      product, mode: "evidence",
      title: "Commerce intelligence",
      promise: "Stored observation facts → deterministic explanation → optional grounded AI.",
      situation: !signedIn ? "Signals need an account. Explanations never invent revenue or demand." : !planActive ? "You can browse once signed in; AI waits on Intelligence." : "Deterministic explanations stay; AI is opt-in per signal.",
      known: knownBase([{ label: "AI on signals", value: aiDone ? "Used" : "Not used", tone: aiDone ? "ok" : "muted" }]),
      attention,
      next,
      authority: {
        canRun: ["List stored signals", "Deterministic explanation from facts"],
        needsApproval: ["AI analysis via explicit header", "Plan changes"],
        alreadyDone: aiDone ? ["Grounded AI attached to a signal explanation"] : [],
      },
      readiness: { signedIn, planActive, evidenceReady: aiDone, aiReady: analysisReady, complete: signedIn && planActive && aiDone },
    };
  }

  if (product === "api") {
    const attention: BriefAttention[] = [];
    if (!signedIn) attention.push({ id: "auth", title: "Sign in", detail: "Keys and asks are account-scoped." });
    if (signedIn && !planActive) attention.push({ id: "plan", title: "Activate API allowance", detail: "Trial or paid request budget before production calls." });
    if (signedIn && planActive && !hasKey) attention.push({ id: "key", title: "No active API key", detail: "Issue a key before playground or Bearer calls." });
    if (signedIn && hasKey && !evidenceReady) attention.push({ id: "ask", title: "No successful ask yet", detail: "Run the playground against stored evidence." });
    const next = !signedIn
      ? { href: "/auth?next=/data/api", label: "Sign in", why: "Keys cannot be issued without an account." }
      : !planActive
        ? { href: "/data/billing?product=api#api", label: "Start API trial", why: "Allowance gates real requests." }
        : !hasKey
          ? { href: "/data/api?tab=keys", label: "Issue API key", why: "Playground and /api/v1 need a live key." }
          : { href: "/data/api?tab=playground", label: "Open playground", why: "Confirm evidence-backed responses before integrating." };
    return {
      product, mode: "activation",
      title: "API workspace",
      promise: "Key → request → evidence → optional grounded AI when enabled.",
      situation: !signedIn ? "Create an account to own keys and usage." : !planActive ? "Billing activation unlocks request budget." : !hasKey ? "Allowance is ready; issue a key next." : evidenceReady ? "Evidence asks are flowing." : "Key ready — run your first evidence ask.",
      known: knownBase([
        { label: "API key", value: hasKey ? "Active" : "None", tone: hasKey ? "ok" : "warn" },
        { label: "Evidence asks", value: evidenceReady ? "Successful" : "None yet", tone: evidenceReady ? "ok" : "muted" },
      ]),
      attention,
      next,
      authority: {
        canRun: ["Playground asks against stored graph", "Read docs and catalog"],
        needsApproval: ["Key creation (account action)", "Paid plan changes", "Grounded AI when enabled"],
        alreadyDone: [...(hasKey ? ["API key issued"] : []), ...(evidenceReady ? ["Evidence ask succeeded"] : []), ...(aiDone ? ["AI analysis recorded"] : [])],
      },
      readiness: { signedIn, planActive, evidenceReady, aiReady: analysisReady, complete: signedIn && planActive && hasKey && evidenceReady },
    };
  }

  if (product === "leads") {
    const attention: BriefAttention[] = [];
    if (!signedIn) attention.push({ id: "auth", title: "Sign in", detail: "Leads entitlements and lists are account-scoped." });
    if (signedIn && !planActive) attention.push({ id: "plan", title: "Activate Leads", detail: "Qualified companies are metered once per period." });
    if (signedIn && planActive && !evidenceReady) attention.push({ id: "discover", title: "No discovery run yet", detail: "Search with evidence; contacts are not sold in current plans." });
    const next = !signedIn
      ? { href: "/auth?next=/data/leads", label: "Sign in", why: "Discovery results belong to your account." }
      : !planActive
        ? { href: "/data/billing?product=leads#leads", label: "Start Leads trial", why: "Company matches consume Leads allowance once per period." }
        : { href: "/data/leads?tab=discover", label: "Open Discover", why: "Start from stored evidence, not purchased contact dumps." };
    return {
      product, mode: "activation",
      title: "Leads workspace",
      promise: "Discover → evidence → optional Intelligence AI. No spam lists.",
      situation: !signedIn ? "Sign in to own discovery and lists." : !planActive ? "Activate Leads to meter qualified companies." : evidenceReady ? "Discovery has produced stored matches." : "Allowance ready — run an evidence-backed search.",
      known: knownBase([{ label: "Discovery", value: evidenceReady ? "Matches recorded" : "Not run", tone: evidenceReady ? "ok" : "muted" }]),
      attention,
      next,
      authority: {
        canRun: ["ICP discover against stored companies", "Save lists and pipeline columns"],
        needsApproval: ["Paid enrichment providers", "Outreach sends", "Mission handoffs"],
        alreadyDone: evidenceReady ? ["Discovery ask succeeded"] : [],
      },
      readiness: { signedIn, planActive, evidenceReady, aiReady: analysisReady, complete: signedIn && planActive && evidenceReady },
    };
  }

  // intelligence
  const attention: BriefAttention[] = [];
  if (!signedIn) attention.push({ id: "auth", title: "Sign in", detail: "Your account owns the evidence graph and usage meters." });
  if (signedIn && !planActive) attention.push({ id: "plan", title: "Activate Intelligence", detail: "Card-required trial, then monthly asks with evidence." });
  if (signedIn && planActive && !evidenceReady) attention.push({ id: "ask", title: "No evidence ask yet", detail: "Ask the graph — empty stays empty; nothing is invented." });
  if (signedIn && planActive && evidenceReady && !aiDone && analysisReady) attention.push({ id: "ai", title: "Grounded AI available", detail: "Optional. Cites only returned facts and labels itself." });
  if (signedIn && planActive && !analysisReady) attention.push({ id: "ai_off", title: "Grounded AI off in this environment", detail: "Deterministic evidence summaries still work." });
  const next = !signedIn
    ? { href: "/auth?next=/data/intelligence", label: "Sign in", why: "Asks and AI meter against your account." }
    : !planActive
      ? { href: "/data/billing?product=intelligence#intelligence", label: "Start Intelligence trial", why: "Allowance unlocks evidence asks." }
      : { href: "/data/intelligence", label: "Ask the graph", why: "Start with stored evidence; add AI only when useful." };
  return {
    product: "intelligence", mode: "activation",
    title: "Intelligence command",
    promise: "Ask → deterministic evidence summary → optional grounded AI.",
    situation: !signedIn ? "Guest view — sign in to own research state." : !planActive ? "Activate Intelligence to ask the graph." : evidenceReady ? (aiDone ? "Evidence and grounded AI are in use." : "Evidence asks are working; AI remains optional.") : "Allowance ready — ask a company question.",
    known: knownBase([
      { label: "Evidence asks", value: evidenceReady ? "Successful" : "None yet", tone: evidenceReady ? "ok" : "muted" },
      { label: "AI analysis", value: aiDone ? "Produced" : analysisReady ? "Available" : "Disabled here", tone: aiDone ? "ok" : "muted" },
    ]),
    attention,
    next,
    authority: {
      canRun: ["Evidence asks on stored graph", "Watchlists and change views"],
      needsApproval: ["Grounded AI analysis (when enabled)", "Plan changes", "Mission escalations"],
      alreadyDone: [...(evidenceReady ? ["Evidence ask succeeded"] : []), ...(aiDone ? ["Grounded AI produced"] : [])],
    },
    readiness: { signedIn, planActive, evidenceReady, aiReady: analysisReady, complete: signedIn && planActive && evidenceReady },
  };
}

/** Compatibility wrapper used by existing UI imports. */
export function productAiWorkflow(
  product: NoroProductId | "verify" | "commerce" | "missions",
  snap: SnapLike | null | undefined,
): ProductAiWorkflow {
  const brief = productOperatingBrief(product, snap);
  // Synthesize readiness steps for any remaining progress consumers.
  const synth = [
    { id: "signed_in", title: "Sign in", detail: "Account owns evidence and meters.", done: brief.readiness.signedIn },
    { id: "plan_active", title: "Activate allowance", detail: "Trial or paid budget for this product.", done: brief.readiness.planActive },
    { id: "evidence", title: "Use evidence", detail: "Successful ask or analysis against stored facts.", done: brief.readiness.evidenceReady || brief.readiness.complete },
  ];
  return {
    ...brief,
    pillar: brief.mode,
    steps: synth,
    nextHref: brief.next.href,
    nextLabel: brief.next.label,
    complete: brief.readiness.complete,
  };
}
