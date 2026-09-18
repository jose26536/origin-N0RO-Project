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
};

function registryStatus(row: SourceRegistryRow): EvidenceStatus {
  if (row.status === "PERMISSION_REQUIRED" || row.availability === "BYOK_ONLY") {
    return "PERMISSION REQUIRED";
  }
  if (row.status === "CREDENTIAL_BLOCKED" || row.availability === "CREDENTIAL_BLOCKED") {
    return "PLAN BLOCKED";
  }
  if (row.status === "PAID" || row.availability === "PAID_PROVIDER") {
    return row.credentialStatus === "present" ? "QUOTA LIMITED" : "PLAN BLOCKED";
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
      name: source,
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

  return [...owned, ...integrations];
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
