import { buildSourceRegistry, type SourceRegistryRow } from "./source-registry";
import { OWNED_SOURCES } from "./owned-network/sources";

export type EvidenceStatus =
  | "LIVE"
  | "ON-DEMAND"
  | "QUOTA LIMITED"
  | "PLAN BLOCKED"
  | "PERMISSION REQUIRED"
  | "NOT PROVEN";

export type EvidenceSourceCard = {
  id: string;
  name: string;
  group: "owned-graph" | "product-integration";
  status: EvidenceStatus;
  why: string;
  credentialPresent: boolean;
  credentialIsNotProof: true;
  dataClasses: string[];
  commercialUseAllowed: boolean;
  storageAllowed: boolean;
  lastSuccess?: string | null;
  contribution?: string;
  auth?: string;
  realCall?: boolean;
  usefulData?: boolean;
  costOrQuota?: string;
  storagePolicy?: string;
  redistributionPolicy?: string;
};

function registryStatus(row: SourceRegistryRow): EvidenceStatus {
  if (row.status === "PERMISSION_REQUIRED" || row.availability === "BYOK_ONLY") {
    return "PERMISSION REQUIRED";
  }
  if (row.status === "CREDENTIAL_BLOCKED" || row.availability === "CREDENTIAL_BLOCKED") {
    return "PLAN BLOCKED";
  }
  if (row.status === "PAID" || row.availability === "PAID_PROVIDER") {
    return row.credentialStatus === "present" ? "ON-DEMAND" : "PLAN BLOCKED";
  }
  if (row.status === "LIVE" || row.status === "FREE") {
    if (row.notes.toLowerCase().includes("live") && row.availability === "GREEN") return "LIVE";
    if (row.availability === "YELLOW") return "ON-DEMAND";
    return "LIVE";
  }
  if (row.availability === "YELLOW") return "ON-DEMAND";
  if (row.availability === "GREEN") return "LIVE";
  return "NOT PROVEN";
}

function ownedStatus(status: string, bulk: boolean): EvidenceStatus {
  if (status === "GREEN" && bulk) return "LIVE";
  if (status === "GREEN") return "ON-DEMAND";
  if (status === "YELLOW") return "ON-DEMAND";
  if (status === "RED") return "PERMISSION REQUIRED";
  return "NOT PROVEN";
}

/** API key presence is never treated as proof of an active source. */
export function evidenceSourceCatalog(env: NodeJS.ProcessEnv = process.env): EvidenceSourceCard[] {
  const owned: EvidenceSourceCard[] = OWNED_SOURCES.map((source) => ({
    id: source.sourceId,
    name: source.sourceName,
    group: "owned-graph",
    status: ownedStatus(source.status, source.bulkIngestAllowed),
    why: source.notes,
    credentialPresent: false,
    credentialIsNotProof: true,
    dataClasses: source.dataClasses,
    commercialUseAllowed: source.commercialUseAllowed,
    storageAllowed: source.storageAllowed,
  }));

  const rows = buildSourceRegistry(env);
  const bySource = new Map<string, SourceRegistryRow[]>();
  for (const row of rows) {
    const list = bySource.get(row.source) ?? [];
    list.push(row);
    bySource.set(row.source, list);
  }

  const rank: Record<EvidenceStatus, number> = {
    "NOT PROVEN": 0,
    "PERMISSION REQUIRED": 1,
    "PLAN BLOCKED": 2,
    "QUOTA LIMITED": 3,
    "ON-DEMAND": 4,
    LIVE: 5,
  };

  const integrations: EvidenceSourceCard[] = [...bySource.entries()].map(([source, list]) => {
    const statuses = list.map(registryStatus);
    const worst = statuses.reduce((a, b) => (rank[a] <= rank[b] ? a : b));
    const credentialPresent = list.some((r) => r.credentialStatus === "present");
    const notes = list.map((r) => r.notes).find(Boolean) ?? "";
    return {
      id: source,
      name: FOCUS_DISPLAY[source] ?? source,
      group: "product-integration",
      status: worst,
      why: credentialPresent
        ? `${notes} Credential present is not treated as live proof.`
        : notes,
      credentialPresent,
      credentialIsNotProof: true,
      dataClasses: [...new Set(list.map((r) => r.endpoint))],
      commercialUseAllowed: list.some((r) => r.commercialUseStatus === "cleared"),
      storageAllowed: list.some((r) => r.storagePolicy !== "do_not_store"),
    };
  });

  const combined = [...owned, ...integrations];
  for (const focus of SOURCE_FOCUS_IDS) {
    if (combined.some((c) => matchesFocus(c.id, focus))) continue;
    const meta = FOCUS_META[focus];
    combined.push({
      id: focus,
      name: meta.name,
      group: "product-integration",
      status: "NOT PROVEN",
      why: meta.why,
      credentialPresent: false,
      credentialIsNotProof: true,
      dataClasses: meta.dataClasses,
      commercialUseAllowed: false,
      storageAllowed: false,
    });
  }
  return overlayProbeResults(combined, []);
}

export function overlayProbeResults(
  cards: EvidenceSourceCard[],
  probes: Array<{
    id: string;
    FINAL_STATUS: EvidenceStatus;
    contribution: string;
    LAST_SUCCESS: string | null;
    note: string;
    AUTH: string;
    REAL_CALL: boolean;
    USEFUL_DATA: boolean;
    COST_OR_QUOTA: string;
    STORAGE_POLICY_STATUS: string;
    REDISTRIBUTION_POLICY_STATUS: string;
    NORO_USE_CASE: string;
  }>,
): EvidenceSourceCard[] {
  if (!probes.length) return cards;
  return cards.map((card) => {
    const probe = probes.find((p) => matchesFocus(card.id, p.id) || matchesFocus(p.id, card.id) || card.id === p.id);
    if (!probe) return card;
    return {
      ...card,
      status: probe.FINAL_STATUS,
      why: `${probe.NORO_USE_CASE} ${probe.contribution} ${probe.note}`.trim(),
      lastSuccess: probe.LAST_SUCCESS,
      contribution: probe.contribution,
      auth: probe.AUTH,
      realCall: probe.REAL_CALL,
      usefulData: probe.USEFUL_DATA,
      costOrQuota: probe.COST_OR_QUOTA,
      storagePolicy: probe.STORAGE_POLICY_STATUS,
      redistributionPolicy: probe.REDISTRIBUTION_POLICY_STATUS,
    };
  });
}

export const SOURCE_FOCUS_IDS = [
  "sec-edgar",
  "openalex",
  "common-crawl",
  "noro-fetch",
  "apollo",
  "coresignal",
  "youtube",
  "brave",
  "news",
  "alpha-vantage",
  "ipinfo",
  "meta",
] as const;

const FOCUS_DISPLAY: Record<string, string> = {
  youtube: "YouTube",
  "ipinfo-lite": "IPinfo",
  ipinfo: "IPinfo",
  meta_facebook: "Meta (Facebook)",
  meta_instagram: "Meta (Instagram)",
  meta_threads: "Meta (Threads)",
  apollo: "Apollo",
  coresignal: "Coresignal",
  "noro-fetch": "NORO web collector",
  "frankfurter-ecb": "ECB / Frankfurter",
};

const FOCUS_META: Record<
  (typeof SOURCE_FOCUS_IDS)[number],
  { name: string; why: string; dataClasses: string[] }
> = {
  "sec-edgar": {
    name: "SEC EDGAR",
    why: "Owned-graph source. Missing from this catalog means the registry did not emit it.",
    dataClasses: ["company"],
  },
  openalex: {
    name: "OpenAlex",
    why: "Owned-graph source. Missing from this catalog means the registry did not emit it.",
    dataClasses: ["company"],
  },
  "common-crawl": {
    name: "Common Crawl",
    why: "Owned-graph source. Missing from this catalog means the registry did not emit it.",
    dataClasses: ["domain"],
  },
  "noro-fetch": {
    name: "NORO web collector",
    why: "Customer-directed fetch. Not a page corpus.",
    dataClasses: ["domain"],
  },
  apollo: { name: "Apollo", why: "Premium people/contact fallback. Not a live owned-graph feed.", dataClasses: ["company"] },
  coresignal: { name: "Coresignal", why: "Premium collect fallback. Not a live owned-graph feed.", dataClasses: ["company"] },
  youtube: { name: "YouTube", why: "Not proven as a live company-graph source in this revision.", dataClasses: ["video"] },
  brave: {
    name: "Brave Search",
    why: "Brave ToS forbid redistribute/resell of search results. Not wired as a NORO corpus source. NOT PROVEN.",
    dataClasses: ["web.search"],
  },
  news: {
    name: "News",
    why: "news.search is catalogued as researching, not served. LEGAL_TERMS_UNVERIFIED. NOT PROVEN.",
    dataClasses: ["news.search"],
  },
  "alpha-vantage": {
    name: "Alpha Vantage",
    why: "Not wired into the live source registry. NOT PROVEN. Credential presence would not change this.",
    dataClasses: ["market"],
  },
  ipinfo: { name: "IPinfo", why: "Lite lookup only if configured. Not treated as company-graph proof.", dataClasses: ["geo"] },
  meta: { name: "Meta", why: "Facebook/Instagram/Threads require app review. Not a live company-graph source.", dataClasses: ["social"] },
};

const FOCUS_ALIASES: Record<string, string[]> = {
  brave: ["brave", "brave_search"],
  news: ["news", "news.search"],
  "alpha-vantage": ["alpha-vantage", "alphavantage", "alpha_vantage"],
  ipinfo: ["ipinfo", "ipinfo-lite"],
  meta: ["meta", "meta_facebook", "meta_instagram", "meta_threads"],
  "noro-fetch": ["noro-fetch"],
};

function matchesFocus(cardId: string, focus: string) {
  if (cardId === focus) return true;
  const aliases = FOCUS_ALIASES[focus] ?? [focus];
  return aliases.some((alias) => cardId === alias || cardId.startsWith(`${alias}_`) || cardId.includes(alias));
}
