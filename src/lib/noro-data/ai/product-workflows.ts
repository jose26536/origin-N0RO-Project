/**
 * Frigade-inspired AI product workflows (first-party).
 * Activation checklists per NORO product — no Frigade SaaS dependency.
 * Audun = Mission Control orchestration; Bernard = grounded evidence analysis.
 */
import type { NoroProductId } from "../types";
import type { AiNativeRuntimeStatus } from "./runtime-status";

export type WorkflowStepId =
  | "signed_in"
  | "plan_active"
  | "evidence_ask"
  | "ai_analysis"
  | "verify_ai"
  | "commerce_ai"
  | "api_key";

export type WorkflowStep = {
  id: WorkflowStepId;
  title: string;
  detail: string;
  href?: string;
  done: boolean;
};

export type ProductAiWorkflow = {
  product: NoroProductId | "verify" | "commerce" | "missions";
  title: string;
  promise: string;
  pillar: "frigade" | "audun" | "bernard";
  steps: WorkflowStep[];
  nextHref: string;
  nextLabel: string;
  complete: boolean;
};

type UsageLike = { used: number; limit: number; remaining: number; period: string };
type SnapLike = {
  account?: { id?: string } | null;
  launchUsage?: Partial<Record<NoroProductId, UsageLike>>;
  keys?: Array<{ revokedAt: string | null }>;
  usage?: Array<{ endpoint: string; status: string }>;
  aiNative?: AiNativeRuntimeStatus;
};

export function productAiWorkflow(
  product: NoroProductId | "verify" | "commerce" | "missions",
  snap: SnapLike | null | undefined,
): ProductAiWorkflow {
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
  const evidenceAsk = Boolean(snap?.usage?.some(u => u.status === "ok" && (u.endpoint === "ASK_RUNS" || u.endpoint === "API_RUNS" || u.endpoint === "LEADS_RUNS")));
  const aiDone = Boolean(snap?.usage?.some(u => u.status === "ok" && u.endpoint === "AI_ANALYSIS"));
  const hasKey = Boolean(snap?.keys?.some(k => !k.revokedAt));
  const analysisReady = Boolean(snap?.aiNative?.analysisEnabled);

  if (product === "missions") {
    const steps: WorkflowStep[] = [
      { id: "signed_in", title: "Sign in", detail: "Mission Control is account-scoped and audited.", href: "/auth?next=/data/missions", done: signedIn },
      { id: "plan_active", title: "Leads entitlement", detail: "Orchestration requires an active Leads plan or trial.", href: "/data/billing?product=leads#leads", done: planActive },
      { id: "evidence_ask", title: "Approve a mission plan", detail: "Agents propose; owners approve. No external actions without a decision.", href: "/data/missions", done: evidenceAsk },
    ];
    return finish("missions", "Mission Control orchestration", "Outcome contracts → owner approval → evidence-backed steps.", "audun", steps, planActive ? "/data/missions" : "/data/billing?product=leads#leads", planActive ? "Open Mission Control" : "Start Leads trial");
  }

  if (product === "intelligence") {
    const steps: WorkflowStep[] = [
      { id: "signed_in", title: "Sign in", detail: "Your account owns the evidence graph and usage meters.", href: "/auth?next=/data/intelligence", done: signedIn },
      { id: "plan_active", title: "Activate Intelligence allowance", detail: "Card-required 2-day trial, then monthly asks with evidence.", href: "/data/billing?product=intelligence#intelligence", done: planActive },
      { id: "evidence_ask", title: "Ask with stored evidence", detail: "NORO returns a deterministic summary from the graph — never invented rows.", href: "/data/intelligence", done: evidenceAsk },
      { id: "ai_analysis", title: "Run grounded AI analysis", detail: analysisReady ? "AI cites only returned facts and labels itself." : "AI analysis is disabled in this environment until an operator enables it.", done: aiDone },
    ];
    return finish("intelligence", "Intelligence AI workflow", "Ask → evidence summary → optional grounded AI.", "frigade", steps, planActive ? "/data/intelligence" : "/data/billing?product=intelligence#intelligence", planActive ? "Ask NORO AI" : "Start Intelligence trial");
  }

  if (product === "verify") {
    const steps: WorkflowStep[] = [
      { id: "signed_in", title: "Sign in", detail: "Analysis uses your Intelligence allowance.", href: "/auth?next=/verify", done: signedIn },
      { id: "plan_active", title: "Intelligence plan for AI", detail: "Verify fields stay registry facts; AI is a separate metered step.", href: "/data/billing?product=intelligence#intelligence", done: planActive },
      { id: "verify_ai", title: "Analyze a verified company", detail: "Re-reads the registry profile server-side; charges only when AI is produced.", href: "/verify", done: aiDone },
    ];
    return finish("verify", "Verify → NORO AI", "Registry facts first. AI analysis second, labelled and cited.", "bernard", steps, "/verify", "Open Verify");
  }

  if (product === "commerce") {
    const steps: WorkflowStep[] = [
      { id: "signed_in", title: "Sign in", detail: "Commerce AI uses Intelligence asks.", href: "/auth?next=/commerce/signals", done: signedIn },
      { id: "plan_active", title: "Intelligence allowance", detail: "Header-gated so a link cannot spend asks.", href: "/data/billing?product=intelligence#intelligence", done: planActive },
      { id: "commerce_ai", title: "Add AI on a signal explanation", detail: "Deterministic explanation always stays; AI is optional.", href: "/commerce/signals", done: aiDone },
    ];
    return finish("commerce", "Commerce AI workflow", "Stored signal facts → optional grounded AI.", "bernard", steps, "/commerce/signals", "Open signals");
  }

  if (product === "api") {
    const steps: WorkflowStep[] = [
      { id: "signed_in", title: "Sign in", detail: "Keys and asks are account-scoped.", href: "/auth?next=/data/api", done: signedIn },
      { id: "plan_active", title: "Activate API allowance", detail: "Trial or paid request budget.", href: "/data/billing?product=api#api", done: planActive },
      { id: "api_key", title: "Issue an API key", detail: "Use the playground or Bearer auth against /api/v1.", href: "/data/api?tab=keys", done: hasKey },
      { id: "evidence_ask", title: "Run an evidence ask", detail: "Playground / NORO AI returns stored matches with sources.", href: "/data/api", done: evidenceAsk },
      { id: "ai_analysis", title: "Grounded AI when enabled", detail: analysisReady ? "Responses include labelled AI analysis when evidence exists." : "AI analysis awaits operator enablement.", done: aiDone },
    ];
    return finish("api", "API AI workflow", "Key → request → evidence → optional AI.", "frigade", steps, hasKey ? "/data/api?tab=playground" : "/data/api?tab=keys", hasKey ? "Open playground" : "Issue API key");
  }

  // leads
  const steps: WorkflowStep[] = [
    { id: "signed_in", title: "Sign in", detail: "Leads entitlements are account-scoped.", href: "/auth?next=/data/leads", done: signedIn },
    { id: "plan_active", title: "Activate Leads allowance", detail: "Qualified companies are metered once per period.", href: "/data/billing?product=leads#leads", done: planActive },
    { id: "evidence_ask", title: "Discover with evidence", detail: "Matches cite stored records. Contacts are not sold in current plans.", href: "/data/leads?tab=discover", done: evidenceAsk },
    { id: "ai_analysis", title: "Optional Intelligence AI", detail: "Use Intelligence asks for grounded analysis on saved companies.", href: "/data/intelligence", done: aiDone },
  ];
  return finish("leads", "Leads AI workflow", "Discover → evidence → optional Intelligence AI.", "frigade", steps, planActive ? "/data/leads?tab=discover" : "/data/billing?product=leads#leads", planActive ? "Open Discover" : "Start Leads trial");
}

function finish(
  product: ProductAiWorkflow["product"],
  title: string,
  promise: string,
  pillar: ProductAiWorkflow["pillar"],
  steps: WorkflowStep[],
  nextHref: string,
  nextLabel: string,
): ProductAiWorkflow {
  const complete = steps.every(s => s.done);
  const next = steps.find(s => !s.done);
  return {
    product, title, promise, pillar, steps, complete,
    nextHref: next?.href ?? nextHref,
    nextLabel: next ? `Next: ${next.title}` : nextLabel,
  };
}
