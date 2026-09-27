/** Capability lifecycle — every capability is always in exactly one of these. */
export type CapabilityState =
  | "researching"
  | "cleared"
  | "deferred"
  | "building"
  | "internal-beta"
  | "paid-beta"
  | "live"
  | "deprecated";

export type SourceClass = "A" | "B" | "C" | "D" | "E";

export type LegalClearance =
  | "CLEARED"
  | "CLEARED WITH CONDITIONS"
  | "NOT CLEARED";

export type FieldProvenance = "raw" | "inferred";

export type EvidenceKind = "FACT" | "ASSUMPTION" | "UNVERIFIED";

export type MoneyTag = {
  amountUsd: number;
  kind: EvidenceKind;
  note: string;
};

export type DataProviderHealth = "up" | "degraded" | "down";

export type NormalizedField = {
  provenance: FieldProvenance;
  value: unknown;
};

export type NormalizedRecord = {
  fields: Record<string, NormalizedField>;
};

export type ProviderFetchResult = {
  ok: true;
  raw: unknown;
  normalized: NormalizedRecord;
  costUsd: number;
  costKind: EvidenceKind;
  quotaUnits?: number;
  quotaBucket?: string;
} | {
  ok: false;
  code: string;
  message: string;
  retryable: boolean;
  quotaUnits?: number;
};

export interface DataProvider {
  id: string;
  capabilityId: string;
  supports(action: string): boolean;
  estimateCost(input: Record<string, unknown>): MoneyTag;
  fetch(input: Record<string, unknown>): Promise<ProviderFetchResult>;
  normalize(raw: unknown): NormalizedRecord;
  health(): Promise<DataProviderHealth>;
  usage(): { requests: number; errors: number };
}

export type CapabilityId =
  | "fx.latest"
  | "fx.convert"
  | "geo.lookup"
  | "web.extract"
  | "web.metadata"
  | "content.search"
  | "content.video"
  | "entity.profile"
  | "youtube.search"
  | "youtube.video"
  | "youtube.channel"
  | "youtube.comments"
  | "youtube.playlist"
  | "market.indicator"
  | "news.search"
  | "search.multi"
  | "social.search"
  | "sim.paid"
  | "companies.search"
  | "companies.profile"
  | "people.search"
  | "people.enrich"
  | "contacts.enrich"
  | "leads.search";

export type CapabilitySpec = {
  id: CapabilityId;
  category:
    | "fx"
    | "geo"
    | "web"
    | "content"
    | "entity"
    | "youtube"
    | "market"
    | "news"
    | "search"
    | "social"
    | "sim"
    | "companies"
    | "people"
    | "contacts"
    | "leads";
  action:
    | "latest"
    | "convert"
    | "lookup"
    | "extract"
    | "metadata"
    | "search"
    | "profile"
    | "video"
    | "channel"
    | "comments"
    | "playlist"
    | "indicator"
    | "multi"
    | "paid"
    | "enrich";
  title: string;
  summary: string;
  state: CapabilityState;
  sourceClass: SourceClass;
  legal: LegalClearance;
  legalNote: string;
  credits: number;
  freshnessSlaSeconds: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  primaryProviderId: string;
  fallbackProviderId: string | null;
  commerciallyRedistributable: boolean;
  accessible: boolean;
  sellingPricePerCallUsd: MoneyTag;
  internalCogsUsd: MoneyTag;
};

export type ApiKeyRecord = {
  id: string;
  accountId: string;
  name: string;
  prefix: string;
  hash: string;
  plaintextOnce?: string;
  scopes: string[];
  revokedAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
};

export type NoroProductId = "api" | "leads" | "intelligence";
export type IntelligencePlanId = "trial" | "pro" | "business" | "enterprise";

export type AccountRecord = {
  id: string;
  email: string;
  plan: "sandbox" | "free" | "builder" | "team";
  creditBalance: number;
  killSwitch: boolean;
  createdAt: string;
  expansionFlag: null | "team-shaped" | "sales-ready";
  preferredProduct: NoroProductId | null;
  intelligencePlan: IntelligencePlanId;
  paidCentsLifetime: number;
  external: boolean;
  /** NORO Verify paid entitlement — orthogonal to free cookie tier. */
  verifyPaid: boolean;
  verifyChecksRemaining: number;
  verifyPeriodEnd: string | null;
};

export type SavedListItem = {
  id: string;
  listId: string;
  kind: "company" | "person" | "lead";
  entityId: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type SavedList = {
  id: string;
  accountId: string;
  product: NoroProductId;
  name: string;
  createdAt: string;
  items: SavedListItem[];
};

export type PaymentRecord = {
  id: string;
  accountId: string;
  packId: string;
  credits: number;
  amountCents: number;
  stripeEventId: string;
  mode: string;
  createdAt: string;
};

export type WebhookEventRecord = {
  id: string;
  stripeEventId: string;
  type: string;
  livemode: boolean;
  outcome: string;
  createdAt: string;
};

export type LedgerEntry = {
  id: string;
  accountId: string;
  delta: number;
  reason: string;
  endpoint?: string;
  requestId?: string;
  createdAt: string;
};

export type UsageEvent = {
  id: string;
  accountId: string;
  keyId: string;
  endpoint: string;
  provider: string;
  credits: number;
  cogsUsd: number;
  latencyMs: number;
  cacheHit: boolean;
  status: "ok" | "error";
  errorCode?: string;
  origin?: string;
  requestId?: string;
  providerUnits?: number;
  customerRevenueUsd?: number;
  grossMarginUsd?: number;
  grossMarginPercent?: number | null;
  storeHit?: boolean;
  createdAt: string;
};

export type MarginLedgerRow = {
  id: string;
  customerId: string;
  noroApiKeyId: string;
  requestId: string;
  endpoint: string;
  provider: string;
  origin: string;
  providerUnits: number;
  providerCostUsd: number;
  customerCreditsCharged: number;
  customerRevenueUsd: number;
  grossMarginUsd: number;
  grossMarginPercent: number | null;
  storeHit: boolean;
  timestamp: string;
  createdAt: string;
};

export type SupportTicket = {
  id: string;
  accountId: string;
  subject: string;
  body: string;
  status: "open" | "replied" | "resolved";
  createdAt: string;
  firstResponseAt: string | null;
  reply?: string;
};

export type GatewaySuccess = {
  ok: true;
  requestId: string;
  capability: CapabilityId;
  data: Record<string, unknown>;
  fieldProvenance: Record<string, FieldProvenance>;
  meta: {
    provider: string;
    cached: boolean;
    creditsCharged: number;
    creditBalance: number;
    freshnessSlaSeconds: number;
    commerciallyRedistributable: boolean;
    origin: "STORE_HIT" | "REFRESH" | "UPSTREAM" | "DERIVED" | "SEARCH" | "BYOK";
    source?: string;
    fetchedAt?: string;
    refreshedAt?: string;
    freshness?: "fresh" | "live" | "aging";
    attribution?: string | null;
    credits_used?: number;
    credits_remaining?: number;
    pagination?: { nextPageToken?: string | null; hasMore?: boolean } | null;
    quote?: {
      providerCostUsd: number;
      customerCreditsCharged?: number;
      credits: number;
      grossRevenueEquivalent?: number;
      estimatedGrossMargin: number | null;
      storeHitSavingsUsd?: number;
      providerCallsAvoided?: number;
      route?: string;
      customerRevenueUsd?: number;
      grossMarginUsd?: number;
      grossMarginPercent?: number | null;
      providerUnits?: number;
    };
  };
};

export type GatewayError = {
  ok: false;
  requestId: string;
  code: string;
  message: string;
  fabricated: false;
  payment_required?: boolean;
};

export type GatewayResponse = GatewaySuccess | GatewayError;

export type ScoreAxes = {
  demand: number;
  margin: number;
  buildDifficulty: number;
  maintenanceRisk: number;
  strategicFit: number;
  defensibility: number;
  synergy: number;
  redistributionRisk: number;
  proofability: number;
  timeToRevenueWeeks: number;
  upstreamDependencyRisk: number;
};

export type ScoredCandidate = {
  id: string;
  title: string;
  axes: ScoreAxes;
  priority: number;
  willingnessToPay: { present: boolean; source: string };
  state: CapabilityState;
};
