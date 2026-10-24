/**
 * AI-native agent professions — product-facing roles mapped from outbound
 * research workflows (e.g. Getlead-style funnels) onto what NORO actually runs.
 *
 * Honest mapping: NORO qualifies companies from stored evidence. People/email
 * purchase, SMTP verify, and live cold send are not silently invented here.
 */

export type AgentProfessionId =
  | "icp"
  | "discover"
  | "verify"
  | "qualify"
  | "draft"
  | "campaign"
  | "track";

export type AgentProfession = {
  id: AgentProfessionId;
  label: string;
  verb: string;
  /** One line for landing / console */
  promise: string;
  /** What NORO does today */
  noroDoes: string;
  /** Explicit boundary — never overclaim */
  boundary: string;
  phase: "understand" | "search" | "reflect" | "apply";
  product: "intelligence" | "leads" | "verify" | "api";
  status: "live" | "draft_only" | "gated";
};

/** Seven professions aligned to Getlead-style outbound, grounded in NORO capabilities. */
export const AGENT_PROFESSIONS: AgentProfession[] = [
  {
    id: "icp",
    label: "ICP",
    verb: "Reading the objective",
    promise: "Understand your offer and ideal customer profile",
    noroDoes: "Parses industry, geo, company class and intent from your ask into a research plan.",
    boundary: "Does not scrape your website into invented buyer personas.",
    phase: "understand",
    product: "intelligence",
    status: "live",
  },
  {
    id: "discover",
    label: "Discover",
    verb: "Finding matching companies",
    promise: "Search the stored B2B graph for companies that fit",
    noroDoes: "Retrieves companies from NORO’s owned/store graph with sources and confidence.",
    boundary: "Company qualification only — contact lists are not invented or resold here.",
    phase: "search",
    product: "leads",
    status: "live",
  },
  {
    id: "verify",
    label: "Verify",
    verb: "Checking identity",
    promise: "Confirm legal identity against official registries",
    noroDoes: "GLEIF / SEC EDGAR field-level evidence when a match exists.",
    boundary: "Does not invent LEIs or mark snapshot results as live checks.",
    phase: "reflect",
    product: "verify",
    status: "live",
  },
  {
    id: "qualify",
    label: "Qualify",
    verb: "Scoring the match",
    promise: "Rank why a company fits — and reject weak matches",
    noroDoes: "Verification + intelligence stages keep or reject with whyMatched and uncertainty.",
    boundary: "Scores come from stored observations, not fabricated intent signals.",
    phase: "reflect",
    product: "intelligence",
    status: "live",
  },
  {
    id: "draft",
    label: "Draft",
    verb: "Preparing outreach",
    promise: "Draft sequence templates with merge variables",
    noroDoes: "Campaign drafts and starter templates on saved lists (Email → Wait → Follow-up).",
    boundary: "Draft only — no live send without a connected sender (cold dispatch gated).",
    phase: "apply",
    product: "leads",
    status: "draft_only",
  },
  {
    id: "campaign",
    label: "Campaign",
    verb: "Running the sequence",
    promise: "Manage campaign lifecycle when a sender is configured",
    noroDoes: "DRAFT → READY → SCHEDULED → SENT lifecycle with sender verification.",
    boundary: "SENDER_CONFIGURATION_REQUIRED until you connect mail. NORO does not invent sends.",
    phase: "apply",
    product: "leads",
    status: "gated",
  },
  {
    id: "track",
    label: "Track",
    verb: "Watching the graph",
    promise: "Watchlists, signals and changes on companies you care about",
    noroDoes: "Store-backed watchlists, snapshot diffs and derived signals.",
    boundary: "No fake meetings booked or reply rates — only stored events.",
    phase: "apply",
    product: "intelligence",
    status: "live",
  },
];

export function professionForPhase(phase: AgentProfession["phase"]): AgentProfession[] {
  return AGENT_PROFESSIONS.filter((p) => p.phase === phase);
}

/** Route a free-text landing ask to the right NORO surface. */
export function routeNativeAsk(raw: string): { href: string; profession: AgentProfessionId; label: string } {
  const q = raw.trim();
  const lower = q.toLowerCase();
  const encoded = encodeURIComponent(q.slice(0, 400));

  if (!q) {
    return { href: "/data/intelligence", profession: "icp", label: "Open Intelligence" };
  }

  const looksDomain =
    /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(q.replace(/\s+/g, "")) ||
    /\b[a-z0-9-]+\.(com|io|co|ai|net|org|fr|de|uk)\b/i.test(q);

  if (/\b(verify|lei|registry|legal name|gleif)\b/.test(lower) || (looksDomain && /\bverify\b/.test(lower))) {
    const stripped = q
      .replace(/\b(verify|lei|registry|legal name|gleif)\b/gi, " ")
      .replace(/^https?:\/\//i, "")
      .trim();
    const host = stripped.split(/[\s/]+/)[0] ?? stripped;
    const company = (host || q).slice(0, 200);
    return {
      href: `/verify?company=${encodeURIComponent(company)}`,
      profession: "verify",
      label: "Verify identity",
    };
  }

  if (looksDomain) {
    const host = q.replace(/^https?:\/\//i, "").split("/")[0] ?? q;
    return {
      href: `/data/intelligence?q=${encodeURIComponent(`What evidence do you have about ${host}?`)}`,
      profession: "qualify",
      label: "Research this company",
    };
  }

  if (
    /\b(lead|leads|prospect|prospects|icp|outbound|cold|campaign|sales)\b/.test(lower) ||
    /\bfind\b[\w\s,-]{0,40}\bcompan(y|ies)\b/.test(lower) ||
    /\bcompanies\b/.test(lower) && /\b(saas|b2b|fintech|startup|similar)\b/.test(lower)
  ) {
    return { href: `/data/leads?q=${encoded}`, profession: "discover", label: "Discover companies" };
  }

  if (/\b(watch|signal|change|trend)\b/.test(lower)) {
    return { href: `/data/intelligence?tab=signals&q=${encoded}`, profession: "track", label: "Open signals" };
  }

  return { href: `/data/intelligence?q=${encoded}`, profession: "icp", label: "Ask Intelligence" };
}
